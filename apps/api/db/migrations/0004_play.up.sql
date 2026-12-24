-- 0004: play, grading and progress procedures (M2, M3).
-- BR-08: nothing here returns IsCorrect, NextSceneId or EndingId before an answer is recorded.

CREATE FUNCTION dbo.fn_SourcesJson(@ContentType VARCHAR(10), @ContentId INT) RETURNS NVARCHAR(MAX) AS
BEGIN
  RETURN ISNULL((
    SELECT s.SourceId AS sourceId, s.Title AS title, s.Author AS author, s.Year AS year, s.PageOrUrl AS pageOrUrl
    FROM dbo.ContentSources c JOIN dbo.Sources s ON s.SourceId = c.SourceId
    WHERE c.ContentType = @ContentType AND c.ContentId = @ContentId ORDER BY s.SourceId FOR JSON PATH, INCLUDE_NULL_VALUES), N'[]');
END
GO

-- Every asset of the chapter ordered by id, so the list says nothing about which
-- option is right (US-40 AC2).
CREATE FUNCTION dbo.fn_PreloadJson(@ChapterId INT) RETURNS NVARCHAR(MAX) AS
BEGIN
  RETURN ISNULL((
    SELECT DISTINCT a.AssetId AS assetId, a.Type AS type, a.Path AS path FROM dbo.Scenes s JOIN dbo.Assets a ON a.AssetId = s.AssetId
    WHERE s.ChapterId = @ChapterId ORDER BY a.AssetId FOR JSON PATH), N'[]');
END
GO

-- What the game client receives when entering a scene: no answers, no endings.
CREATE FUNCTION dbo.fn_SceneJson(@SceneId INT) RETURNS NVARCHAR(MAX) AS
BEGIN
  RETURN (
    SELECT s.SceneId AS sceneId, s.ChapterId AS chapterId, s.Title AS title,
      a.AssetId AS [asset.assetId], a.Type AS [asset.type], a.Path AS [asset.path],
      JSON_QUERY(dbo.fn_SourcesJson('scene', s.SceneId)) AS sources,
      JSON_QUERY(ISNULL((SELECT l.LineId AS lineId, l.Speaker AS speaker, l.Content AS content FROM dbo.DialogueLines l
        WHERE l.SceneId = s.SceneId ORDER BY l.SortOrder, l.LineId FOR JSON PATH, INCLUDE_NULL_VALUES), '[]')) AS lines,
      p.ChoicePointId AS [choicePoint.choicePointId], p.Question AS [choicePoint.question],
      JSON_QUERY((SELECT o.OptionId AS optionId, o.Content AS content FROM dbo.Options o
        WHERE o.ChoicePointId = p.ChoicePointId ORDER BY o.SortOrder, o.OptionId FOR JSON PATH)) AS [choicePoint.options],
      JSON_QUERY(dbo.fn_PreloadJson(s.ChapterId)) AS preload
    FROM dbo.Scenes s JOIN dbo.Assets a ON a.AssetId = s.AssetId LEFT JOIN dbo.ChoicePoints p ON p.SceneId = s.SceneId
    WHERE s.SceneId = @SceneId FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
END
GO

CREATE PROCEDURE dbo.usp_Play_RequireOpenChapter @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @Status VARCHAR(10), @Visibility VARCHAR(10);
  SELECT @Status = Status, @Visibility = Visibility FROM dbo.Chapters WHERE ChapterId = @ChapterId;
  IF @Visibility = 'soon' THROW 50409, 'CHAPTER_COMING_SOON', 1;
  -- Drafts and hidden chapters look exactly like missing ones (US-39 AC3).
  IF @Status IS NULL OR @Status <> 'published' OR @Visibility <> 'open' THROW 50404, 'CHAPTER_NOT_FOUND', 1;
END
GO

CREATE PROCEDURE dbo.usp_Play_ListChapters AS
BEGIN
  SET NOCOUNT ON;
  SELECT ChapterId, Title, Era, Visibility, CASE WHEN Visibility = 'open' THEN Description END AS Description
  FROM dbo.Chapters WHERE (Status = 'published' AND Visibility = 'open') OR Visibility = 'soon' ORDER BY SortOrder, ChapterId;
END
GO

CREATE PROCEDURE dbo.usp_Play_ListProgress @UserId INT AS
BEGIN
  SET NOCOUNT ON;
  SELECT ChapterId, Status FROM dbo.Progress WHERE UserId = @UserId;
END
GO

CREATE PROCEDURE dbo.usp_Play_GetChapter @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;
  SELECT ChapterId, Title, Description, Era, Intro, dbo.fn_SourcesJson('chapter', ChapterId) AS SourcesJson,
    dbo.fn_PreloadJson(ChapterId) AS PreloadJson FROM dbo.Chapters WHERE ChapterId = @ChapterId;
END
GO

CREATE PROCEDURE dbo.usp_Play_Start @UserId INT, @ChapterId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;
  -- Pressing Start twice (or in two tabs) keeps one row and never moves an existing save.
  INSERT dbo.Progress (UserId, ChapterId, SceneId, Status)
  SELECT @UserId, c.ChapterId, c.StartSceneId, 'playing' FROM dbo.Chapters c
  WHERE c.ChapterId = @ChapterId AND NOT EXISTS (SELECT 1 FROM dbo.Progress WITH (UPDLOCK, HOLDLOCK) WHERE UserId = @UserId AND ChapterId = @ChapterId);
  SELECT ChapterId, SceneId, ChoicePointId, Status, RunNo, dbo.fn_SceneJson(SceneId) AS SceneJson FROM dbo.Progress WHERE UserId = @UserId AND ChapterId = @ChapterId;
END
GO

CREATE PROCEDURE dbo.usp_Play_Continue @UserId INT, @ChapterId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;
  DECLARE @SceneId INT, @PointId INT, @RunNo INT, @Status VARCHAR(10), @Updated BIT = 0;
  BEGIN TRAN;
  SELECT @SceneId = SceneId, @PointId = ChoicePointId, @RunNo = RunNo, @Status = Status
  FROM dbo.Progress WITH (UPDLOCK, HOLDLOCK) WHERE UserId = @UserId AND ChapterId = @ChapterId;
  IF @RunNo IS NULL THROW 50404, 'PROGRESS_NOT_FOUND', 1;
  -- A save without a scene, or with a scene of another chapter, is damaged (US-10 AC2).
  IF @SceneId IS NULL OR EXISTS (SELECT 1 FROM dbo.Scenes WHERE SceneId = @SceneId AND ChapterId <> @ChapterId)
    THROW 50409, 'SAVE_BROKEN', 1;

  IF @Status = 'playing' AND NOT EXISTS (SELECT 1 FROM dbo.Scenes WHERE SceneId = @SceneId)
  BEGIN
    -- The scene was deleted by an editor: go back to the latest choice point that still exists (US-10 AC3).
    SELECT @SceneId = NULL, @PointId = NULL, @Updated = 1;
    SELECT TOP 1 @SceneId = p.SceneId, @PointId = p.ChoicePointId
    FROM dbo.ChoiceLogs g JOIN dbo.ChoicePoints p ON p.ChoicePointId = g.ChoicePointId JOIN dbo.Scenes s ON s.SceneId = p.SceneId AND s.ChapterId = @ChapterId
    WHERE g.UserId = @UserId AND g.ChapterId = @ChapterId AND g.RunNo = @RunNo ORDER BY g.LogId DESC;
    IF @SceneId IS NULL SELECT @SceneId = StartSceneId FROM dbo.Chapters WHERE ChapterId = @ChapterId;
  END
  -- The choice point alone may have been replaced: enter the scene from its beginning.
  IF @PointId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.ChoicePoints WHERE ChoicePointId = @PointId AND SceneId = @SceneId)
    SELECT @PointId = NULL, @Updated = 1;
  IF @Updated = 1
    UPDATE dbo.Progress SET SceneId = @SceneId, ChoicePointId = @PointId, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND ChapterId = @ChapterId;
  COMMIT;
  SELECT @ChapterId AS ChapterId, @SceneId AS SceneId, @PointId AS ChoicePointId, @Status AS Status, @RunNo AS RunNo, @Updated AS ContentUpdated,
    CASE WHEN @Status = 'playing' THEN dbo.fn_SceneJson(@SceneId) END AS SceneJson;
END
GO

-- Replaying keeps every ChoiceLogs row; only the run number moves on (US-11).
CREATE PROCEDURE dbo.usp_Play_Restart @UserId INT, @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;
  UPDATE p SET SceneId = c.StartSceneId, ChoicePointId = NULL, Status = 'playing', RunNo = p.RunNo + 1,
    StartedAt = SYSUTCDATETIME(), CompletedAt = NULL, UpdatedAt = SYSUTCDATETIME()
  FROM dbo.Progress p JOIN dbo.Chapters c ON c.ChapterId = p.ChapterId WHERE p.UserId = @UserId AND p.ChapterId = @ChapterId;
  IF @@ROWCOUNT = 0 THROW 50404, 'PROGRESS_NOT_FOUND', 1;
  SELECT ChapterId, SceneId, ChoicePointId, Status, RunNo, dbo.fn_SceneJson(SceneId) AS SceneJson FROM dbo.Progress WHERE UserId = @UserId AND ChapterId = @ChapterId;
END
GO

CREATE PROCEDURE dbo.usp_Play_GetScene @UserId INT, @SceneId INT AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @ChapterId INT = (SELECT ChapterId FROM dbo.Scenes WHERE SceneId = @SceneId);
  IF @ChapterId IS NULL THROW 50404, 'SCENE_NOT_FOUND', 1;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;
  -- Reading ahead would reveal which option was right, so only the current scene is served.
  IF NOT EXISTS (SELECT 1 FROM dbo.Progress WHERE UserId = @UserId AND ChapterId = @ChapterId AND SceneId = @SceneId AND Status = 'playing')
    THROW 50403, 'SCENE_NOT_REACHED', 1;
  SELECT dbo.fn_SceneJson(@SceneId) AS Json;
END
GO

-- Save point (US-37). Rejected when another tab already moved on (US-37 AC4).
CREATE PROCEDURE dbo.usp_Play_ReachChoicePoint @UserId INT, @ChoicePointId INT AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @SceneId INT, @ChapterId INT;
  SELECT @SceneId = p.SceneId, @ChapterId = s.ChapterId FROM dbo.ChoicePoints p JOIN dbo.Scenes s ON s.SceneId = p.SceneId WHERE p.ChoicePointId = @ChoicePointId;
  IF @SceneId IS NULL THROW 50404, 'CHOICE_POINT_NOT_FOUND', 1;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;
  UPDATE dbo.Progress SET ChoicePointId = @ChoicePointId, UpdatedAt = SYSUTCDATETIME()
  WHERE UserId = @UserId AND ChapterId = @ChapterId AND SceneId = @SceneId AND Status = 'playing';
  IF @@ROWCOUNT = 0 THROW 50409, 'PROGRESS_CHANGED', 1;
END
GO

CREATE FUNCTION dbo.fn_EndingJson(@EndingId INT) RETURNS NVARCHAR(MAX) AS
BEGIN
  RETURN (SELECT EndingId AS endingId, Title AS title, Consequence AS consequence, Explanation AS explanation,
      JSON_QUERY(dbo.fn_SourcesJson('ending', EndingId)) AS sources
    FROM dbo.Endings WHERE EndingId = @EndingId FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
END
GO

-- Grading (US-14, US-38, US-39). One transaction writes the log and moves the save point.
CREATE PROCEDURE dbo.usp_Play_Answer @UserId INT, @ChoicePointId INT, @OptionId INT, @RequestKey UNIQUEIDENTIFIER AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @SceneId INT, @ChapterId INT, @RunNo INT, @Correct BIT, @Next INT, @Ending INT;
  SELECT @SceneId = p.SceneId, @ChapterId = s.ChapterId FROM dbo.ChoicePoints p JOIN dbo.Scenes s ON s.SceneId = p.SceneId WHERE p.ChoicePointId = @ChoicePointId;
  IF @SceneId IS NULL THROW 50404, 'CHOICE_POINT_NOT_FOUND', 1;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;

  BEGIN TRAN;
  -- Locking the player's progress row makes simultaneous answers wait for each other.
  DECLARE @CurScene INT, @CurStatus VARCHAR(10);
  SELECT @CurScene = SceneId, @CurStatus = Status, @RunNo = RunNo FROM dbo.Progress WITH (UPDLOCK, HOLDLOCK) WHERE UserId = @UserId AND ChapterId = @ChapterId;

  -- Same request key again: return the FIRST result, whatever option is sent now (BR-15).
  SELECT @Correct = IsCorrect, @Next = NextSceneId, @Ending = EndingId FROM dbo.ChoiceLogs WHERE UserId = @UserId AND RequestKey = @RequestKey;
  IF @Correct IS NULL
  BEGIN
    IF @CurScene IS NULL OR @CurScene <> @SceneId OR @CurStatus <> 'playing' THROW 50409, 'PROGRESS_CHANGED', 1;
    SELECT @Correct = IsCorrect, @Next = NextSceneId, @Ending = EndingId FROM dbo.Options WHERE OptionId = @OptionId AND ChoicePointId = @ChoicePointId;
    IF @Correct IS NULL THROW 50400, 'OPTION_INVALID', 1;
    INSERT dbo.ChoiceLogs (UserId, ChapterId, RunNo, ChoicePointId, OptionId, IsCorrect, EndingId, NextSceneId, RequestKey)
    VALUES (@UserId, @ChapterId, @RunNo, @ChoicePointId, @OptionId, @Correct, @Ending, @Next, @RequestKey);
    IF @Correct = 0
      UPDATE dbo.Progress SET ChoicePointId = @ChoicePointId, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND ChapterId = @ChapterId;
    ELSE IF @Next IS NOT NULL
      UPDATE dbo.Progress SET SceneId = @Next, ChoicePointId = NULL, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND ChapterId = @ChapterId;
    ELSE
      UPDATE dbo.Progress SET ChoicePointId = @ChoicePointId, Status = 'completed', CompletedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
      WHERE UserId = @UserId AND ChapterId = @ChapterId;
  END
  COMMIT;
  SELECT @Correct AS IsCorrect, @Next AS NextSceneId, dbo.fn_EndingJson(@Ending) AS EndingJson;
END
GO

-- Counts one retry per wrong answer; safe to send again after a network error (US-17 AC2).
CREATE PROCEDURE dbo.usp_Play_Retry @UserId INT, @ChoicePointId INT, @RequestKey UNIQUEIDENTIFIER AS
BEGIN
  SET NOCOUNT ON;
  UPDATE dbo.ChoiceLogs SET RetriedAt = ISNULL(RetriedAt, SYSUTCDATETIME())
  WHERE UserId = @UserId AND RequestKey = @RequestKey AND ChoicePointId = @ChoicePointId AND IsCorrect = 0;
  IF @@ROWCOUNT = 0 THROW 50404, 'CHOICE_NOT_FOUND', 1;
END
GO

CREATE PROCEDURE dbo.usp_Play_GetSummary @UserId INT, @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  EXEC dbo.usp_Play_RequireOpenChapter @ChapterId;
  DECLARE @RunNo INT, @Status VARCHAR(10);
  SELECT @RunNo = RunNo, @Status = Status FROM dbo.Progress WHERE UserId = @UserId AND ChapterId = @ChapterId;
  IF @RunNo IS NULL THROW 50404, 'PROGRESS_NOT_FOUND', 1;
  IF @Status <> 'completed' THROW 50409, 'CHAPTER_NOT_COMPLETED', 1;
  SELECT c.Title, c.Summary, dbo.fn_SourcesJson('chapter', c.ChapterId) AS SourcesJson,
    (SELECT COUNT(*) FROM dbo.ChoiceLogs g WHERE g.UserId = @UserId AND g.ChapterId = @ChapterId AND g.RunNo = @RunNo AND g.IsCorrect = 0) AS WrongCount,
    (SELECT COUNT(g.RetriedAt) FROM dbo.ChoiceLogs g WHERE g.UserId = @UserId AND g.ChapterId = @ChapterId AND g.RunNo = @RunNo) AS RetryCount
  FROM dbo.Chapters c WHERE c.ChapterId = @ChapterId;
  SELECT e.EndingId, e.Title, COUNT(*) AS Times FROM dbo.ChoiceLogs g JOIN dbo.Endings e ON e.EndingId = g.EndingId
  WHERE g.UserId = @UserId AND g.ChapterId = @ChapterId AND g.RunNo = @RunNo GROUP BY e.EndingId, e.Title ORDER BY MIN(g.LogId);
END
GO
