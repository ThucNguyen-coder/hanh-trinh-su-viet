-- 0003: content authoring and publishing procedures (M4, M5.2).
-- Lists (sources, dialogue lines, options, orders) arrive as JSON and are read with OPENJSON.

-- Published chapters are read-only: unpublish first. This keeps BR-09..BR-12 true
-- for everything players can see.
CREATE PROCEDURE dbo.usp_Content_RequireEditable @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @Status VARCHAR(10) = (SELECT Status FROM dbo.Chapters WITH (UPDLOCK, HOLDLOCK) WHERE ChapterId = @ChapterId);
  IF @Status IS NULL THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  IF @Status = 'published' THROW 50409, 'CHAPTER_PUBLISHED', 1;
  IF @Status = 'pending' THROW 50409, 'CHAPTER_PENDING', 1;
END
GO

-- Replaces the sources of one content item. @WasFlagged/@NeedsCheck enforce US-28:
-- the "needs checking" flag can be removed only when at least one source is attached.
CREATE PROCEDURE dbo.usp_Content_SetSources
  @ContentType VARCHAR(10), @ContentId INT, @SourceIds NVARCHAR(MAX), @WasFlagged BIT, @NeedsCheck BIT
AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @Ids TABLE (SourceId INT PRIMARY KEY);
  INSERT @Ids SELECT DISTINCT CAST(value AS INT) FROM OPENJSON(ISNULL(@SourceIds, '[]'));
  IF EXISTS (SELECT 1 FROM @Ids i WHERE NOT EXISTS (SELECT 1 FROM dbo.Sources s WHERE s.SourceId = i.SourceId))
    THROW 50400, 'SOURCE_NOT_FOUND', 1;
  IF @WasFlagged = 1 AND @NeedsCheck = 0 AND NOT EXISTS (SELECT 1 FROM @Ids)
    THROW 50409, 'SOURCE_REQUIRED', 1;
  DELETE dbo.ContentSources WHERE ContentType = @ContentType AND ContentId = @ContentId
    AND SourceId NOT IN (SELECT SourceId FROM @Ids);
  INSERT dbo.ContentSources (SourceId, ContentType, ContentId)
  SELECT i.SourceId, @ContentType, @ContentId FROM @Ids i
  WHERE NOT EXISTS (SELECT 1 FROM dbo.ContentSources c
                    WHERE c.ContentType = @ContentType AND c.ContentId = @ContentId AND c.SourceId = i.SourceId);
END
GO

------------------------------------------------------------------ chapters
CREATE PROCEDURE dbo.usp_Content_ListChapters AS
BEGIN
  SET NOCOUNT ON;
  SELECT c.ChapterId, c.Title, c.Era, c.SortOrder, c.Visibility, c.Status,
         (SELECT COUNT(*) FROM dbo.Scenes s WHERE s.ChapterId = c.ChapterId) AS SceneCount, c.UpdatedAt
  FROM dbo.Chapters c ORDER BY c.SortOrder, c.ChapterId;
END
GO

-- Whole chapter for the editor, as one JSON document. Contains the answers, so
-- only the /admin API may call it.
CREATE PROCEDURE dbo.usp_Content_GetChapter @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  IF NOT EXISTS (SELECT 1 FROM dbo.Chapters WHERE ChapterId = @ChapterId) THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  SELECT (
    SELECT c.ChapterId AS chapterId, c.Title AS title, c.Description AS description, c.Era AS era,
      c.SortOrder AS sortOrder, c.Visibility AS visibility, c.Status AS status, c.Intro AS intro, c.Summary AS summary,
      c.StartSceneId AS startSceneId, c.NeedsCheck AS needsCheck,
      JSON_QUERY(ISNULL((SELECT cs.SourceId AS id FROM dbo.ContentSources cs WHERE cs.ContentType = 'chapter' AND cs.ContentId = c.ChapterId FOR JSON PATH), '[]')) AS sources,
      JSON_QUERY(ISNULL((
        SELECT s.SceneId AS sceneId, s.Title AS title, s.AssetId AS assetId, s.SortOrder AS sortOrder, s.NeedsCheck AS needsCheck,
          JSON_QUERY(ISNULL((SELECT cs.SourceId AS id FROM dbo.ContentSources cs WHERE cs.ContentType = 'scene' AND cs.ContentId = s.SceneId FOR JSON PATH), '[]')) AS sources,
          JSON_QUERY(ISNULL((
            SELECT l.LineId AS lineId, l.Speaker AS speaker, l.Content AS content, l.NeedsCheck AS needsCheck,
              JSON_QUERY(ISNULL((SELECT cs.SourceId AS id FROM dbo.ContentSources cs WHERE cs.ContentType = 'line' AND cs.ContentId = l.LineId FOR JSON PATH), '[]')) AS sources
            FROM dbo.DialogueLines l WHERE l.SceneId = s.SceneId ORDER BY l.SortOrder, l.LineId FOR JSON PATH, INCLUDE_NULL_VALUES), '[]')) AS lines,
          JSON_QUERY((
            SELECT p.ChoicePointId AS choicePointId, p.Question AS question,
              JSON_QUERY((
                SELECT o.OptionId AS optionId, o.Content AS content, o.IsCorrect AS isCorrect, o.NextSceneId AS nextSceneId,
                  o.EndingId AS endingId, o.NeedsCheck AS needsCheck,
                  JSON_QUERY(ISNULL((SELECT cs.SourceId AS id FROM dbo.ContentSources cs WHERE cs.ContentType = 'option' AND cs.ContentId = o.OptionId FOR JSON PATH), '[]')) AS sources
                FROM dbo.Options o WHERE o.ChoicePointId = p.ChoicePointId ORDER BY o.SortOrder, o.OptionId FOR JSON PATH, INCLUDE_NULL_VALUES)) AS options
            FROM dbo.ChoicePoints p WHERE p.SceneId = s.SceneId FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)) AS choicePoint
        FROM dbo.Scenes s WHERE s.ChapterId = c.ChapterId ORDER BY s.SortOrder, s.SceneId FOR JSON PATH, INCLUDE_NULL_VALUES), '[]')) AS scenes,
      JSON_QUERY(ISNULL((
        SELECT e.EndingId AS endingId, e.Title AS title, e.Consequence AS consequence, e.Explanation AS explanation, e.NeedsCheck AS needsCheck,
          JSON_QUERY(ISNULL((SELECT cs.SourceId AS id FROM dbo.ContentSources cs WHERE cs.ContentType = 'ending' AND cs.ContentId = e.EndingId FOR JSON PATH), '[]')) AS sources
        FROM dbo.Endings e WHERE e.ChapterId = c.ChapterId ORDER BY e.EndingId FOR JSON PATH, INCLUDE_NULL_VALUES), '[]')) AS endings,
      JSON_QUERY(ISNULL((
        SELECT TOP 20 g.Action AS action, g.Reason AS reason, u.DisplayName AS userName, g.CreatedAt AS createdAt
        FROM dbo.PublishLogs g LEFT JOIN dbo.Users u ON u.UserId = g.UserId
        WHERE g.ChapterId = c.ChapterId ORDER BY g.LogId DESC FOR JSON PATH, INCLUDE_NULL_VALUES), '[]')) AS publishLogs
    FROM dbo.Chapters c WHERE c.ChapterId = @ChapterId
    FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES
  ) AS Json;
END
GO

CREATE PROCEDURE dbo.usp_Content_CreateChapter @Title NVARCHAR(200), @Description NVARCHAR(1000), @Era NVARCHAR(100) AS
BEGIN
  SET NOCOUNT ON;
  INSERT dbo.Chapters (Title, Description, Era, SortOrder)
  SELECT @Title, @Description, @Era, ISNULL(MAX(SortOrder), 0) + 1 FROM dbo.Chapters;
  SELECT CAST(SCOPE_IDENTITY() AS INT) AS ChapterId;
END
GO

CREATE PROCEDURE dbo.usp_Content_UpdateChapter
  @ChapterId INT, @Title NVARCHAR(200), @Description NVARCHAR(1000), @Era NVARCHAR(100),
  @Intro NVARCHAR(MAX), @Summary NVARCHAR(MAX), @NeedsCheck BIT, @SourceIds NVARCHAR(MAX)
AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  DECLARE @Was BIT = (SELECT NeedsCheck FROM dbo.Chapters WHERE ChapterId = @ChapterId);
  UPDATE dbo.Chapters SET Title = @Title, Description = @Description, Era = @Era, Intro = @Intro, Summary = @Summary,
    NeedsCheck = @NeedsCheck, UpdatedAt = SYSUTCDATETIME() WHERE ChapterId = @ChapterId;
  EXEC dbo.usp_Content_SetSources 'chapter', @ChapterId, @SourceIds, @Was, @NeedsCheck;
  COMMIT;
END
GO

CREATE PROCEDURE dbo.usp_Content_SetStartScene @ChapterId INT, @SceneId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  IF NOT EXISTS (SELECT 1 FROM dbo.Scenes WHERE SceneId = @SceneId AND ChapterId = @ChapterId) THROW 50400, 'SCENE_NOT_IN_CHAPTER', 1;
  UPDATE dbo.Chapters SET StartSceneId = @SceneId, UpdatedAt = SYSUTCDATETIME() WHERE ChapterId = @ChapterId;
  COMMIT;
END
GO

-- Order and visibility stay editable while published (US-62).
CREATE PROCEDURE dbo.usp_Content_SetChapterOrder @ChapterIds NVARCHAR(MAX) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  IF EXISTS (SELECT ChapterId FROM dbo.Chapters WITH (UPDLOCK, HOLDLOCK) EXCEPT SELECT CAST(value AS INT) FROM OPENJSON(@ChapterIds))
     OR (SELECT COUNT(*) FROM OPENJSON(@ChapterIds)) <> (SELECT COUNT(*) FROM dbo.Chapters)
    THROW 50400, 'ORDER_MISMATCH', 1;
  UPDATE c SET SortOrder = CAST(j.[key] AS INT) + 1, UpdatedAt = SYSUTCDATETIME()
  FROM dbo.Chapters c JOIN OPENJSON(@ChapterIds) j ON CAST(j.value AS INT) = c.ChapterId;
  COMMIT;
END
GO

CREATE PROCEDURE dbo.usp_Content_SetVisibility @ChapterId INT, @Visibility VARCHAR(10) AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @Status VARCHAR(10) = (SELECT Status FROM dbo.Chapters WHERE ChapterId = @ChapterId);
  IF @Status IS NULL THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  IF @Visibility = 'open' AND @Status <> 'published' THROW 50409, 'PUBLISH_FIRST', 1;
  UPDATE dbo.Chapters SET Visibility = @Visibility, UpdatedAt = SYSUTCDATETIME() WHERE ChapterId = @ChapterId;
END
GO

------------------------------------------------------------------ scenes
CREATE PROCEDURE dbo.usp_Content_SaveScene
  @SceneId INT, @ChapterId INT, @Title NVARCHAR(200), @AssetId INT, @NeedsCheck BIT, @SourceIds NVARCHAR(MAX)
AS -- @SceneId NULL creates; otherwise @ChapterId is ignored
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @Was BIT = 0;
  BEGIN TRAN;
  IF @SceneId IS NOT NULL
  BEGIN
    SELECT @ChapterId = NULL;
    SELECT @ChapterId = ChapterId, @Was = NeedsCheck FROM dbo.Scenes WHERE SceneId = @SceneId;
    IF @ChapterId IS NULL THROW 50404, 'SCENE_NOT_FOUND', 1;
  END
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  IF NOT EXISTS (SELECT 1 FROM dbo.Assets WHERE AssetId = @AssetId) THROW 50400, 'ASSET_NOT_FOUND', 1;
  IF @SceneId IS NULL
  BEGIN
    INSERT dbo.Scenes (ChapterId, AssetId, Title, SortOrder, NeedsCheck)
    SELECT @ChapterId, @AssetId, @Title, ISNULL(MAX(SortOrder), 0) + 1, @NeedsCheck FROM dbo.Scenes WHERE ChapterId = @ChapterId;
    SET @SceneId = SCOPE_IDENTITY();
    -- The first scene becomes the start scene; the editor can change it later.
    UPDATE dbo.Chapters SET StartSceneId = @SceneId WHERE ChapterId = @ChapterId AND StartSceneId IS NULL;
  END
  ELSE
    UPDATE dbo.Scenes SET Title = @Title, AssetId = @AssetId, NeedsCheck = @NeedsCheck, UpdatedAt = SYSUTCDATETIME() WHERE SceneId = @SceneId;
  EXEC dbo.usp_Content_SetSources 'scene', @SceneId, @SourceIds, @Was, @NeedsCheck;
  COMMIT;
  SELECT @SceneId AS SceneId;
END
GO

CREATE PROCEDURE dbo.usp_Content_SetSceneOrder @ChapterId INT, @SceneIds NVARCHAR(MAX) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  IF EXISTS (SELECT SceneId FROM dbo.Scenes WHERE ChapterId = @ChapterId EXCEPT SELECT CAST(value AS INT) FROM OPENJSON(@SceneIds))
     OR (SELECT COUNT(*) FROM OPENJSON(@SceneIds)) <> (SELECT COUNT(*) FROM dbo.Scenes WHERE ChapterId = @ChapterId)
    THROW 50400, 'ORDER_MISMATCH', 1;
  UPDATE s SET SortOrder = CAST(j.[key] AS INT) + 1, UpdatedAt = SYSUTCDATETIME()
  FROM dbo.Scenes s JOIN OPENJSON(@SceneIds) j ON CAST(j.value AS INT) = s.SceneId;
  COMMIT;
END
GO

-- Returns the places that still use the scene. Rows returned = nothing was deleted (US-24 AC2).
CREATE PROCEDURE dbo.usp_Content_DeleteScene @SceneId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @ChapterId INT = (SELECT ChapterId FROM dbo.Scenes WHERE SceneId = @SceneId);
  IF @ChapterId IS NULL THROW 50404, 'SCENE_NOT_FOUND', 1;
  DECLARE @Usage TABLE (ContentType VARCHAR(10), ContentId INT, Label NVARCHAR(1200));
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  INSERT @Usage
  SELECT 'option', o.OptionId, s.Title + N' → ' + o.Content
  FROM dbo.Options o JOIN dbo.ChoicePoints p ON p.ChoicePointId = o.ChoicePointId JOIN dbo.Scenes s ON s.SceneId = p.SceneId
  WHERE o.NextSceneId = @SceneId AND p.SceneId <> @SceneId;
  INSERT @Usage SELECT 'chapter', ChapterId, N'Cảnh bắt đầu của chương ' + Title FROM dbo.Chapters
  WHERE StartSceneId = @SceneId AND EXISTS (SELECT 1 FROM dbo.Scenes WHERE ChapterId = @ChapterId AND SceneId <> @SceneId);
  IF NOT EXISTS (SELECT 1 FROM @Usage)
  BEGIN
    UPDATE dbo.Chapters SET StartSceneId = NULL WHERE StartSceneId = @SceneId;
    DELETE dbo.ContentSources WHERE (ContentType = 'scene' AND ContentId = @SceneId)
      OR (ContentType = 'line' AND ContentId IN (SELECT LineId FROM dbo.DialogueLines WHERE SceneId = @SceneId))
      OR (ContentType = 'option' AND ContentId IN (SELECT o.OptionId FROM dbo.Options o JOIN dbo.ChoicePoints p ON p.ChoicePointId = o.ChoicePointId WHERE p.SceneId = @SceneId));
    DELETE dbo.ChoicePoints WHERE SceneId = @SceneId;
    DELETE dbo.Scenes WHERE SceneId = @SceneId;
  END
  COMMIT;
  SELECT ContentType, ContentId, Label FROM @Usage;
END
GO

-- Saves the whole list: rows with a known lineId are updated, others added, missing ones deleted.
-- @Lines: [{ "lineId": 1|null, "speaker": "..."|null, "content": "...", "needsCheck": false, "sourceIds": [1] }]
CREATE PROCEDURE dbo.usp_Content_SaveDialogues @SceneId INT, @Lines NVARCHAR(MAX) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @ChapterId INT = (SELECT ChapterId FROM dbo.Scenes WHERE SceneId = @SceneId);
  IF @ChapterId IS NULL THROW 50404, 'SCENE_NOT_FOUND', 1;
  DECLARE @In TABLE (Pos INT PRIMARY KEY, LineId INT, Speaker NVARCHAR(100), Content NVARCHAR(1000), NeedsCheck BIT, SourceIds NVARCHAR(MAX));
  INSERT @In
  SELECT CAST(a.[key] AS INT) + 1, l.LineId, l.Speaker, l.Content, ISNULL(l.NeedsCheck, 0), l.SourceIds
  FROM OPENJSON(@Lines) a CROSS APPLY OPENJSON(a.value) WITH (LineId INT '$.lineId', Speaker NVARCHAR(100) '$.speaker',
    Content NVARCHAR(1000) '$.content', NeedsCheck BIT '$.needsCheck', SourceIds NVARCHAR(MAX) '$.sourceIds' AS JSON) l;
  IF EXISTS (SELECT 1 FROM @In WHERE Content IS NULL OR LEN(Content) = 0) THROW 50400, 'CONTENT_REQUIRED', 1;

  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  IF EXISTS (SELECT 1 FROM @In i WHERE i.LineId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.DialogueLines d WHERE d.LineId = i.LineId AND d.SceneId = @SceneId))
    THROW 50404, 'LINE_NOT_FOUND', 1;
  DELETE cs FROM dbo.ContentSources cs JOIN dbo.DialogueLines d ON cs.ContentType = 'line' AND cs.ContentId = d.LineId
  WHERE d.SceneId = @SceneId AND NOT EXISTS (SELECT 1 FROM @In i WHERE i.LineId = d.LineId);
  DELETE d FROM dbo.DialogueLines d WHERE d.SceneId = @SceneId AND NOT EXISTS (SELECT 1 FROM @In i WHERE i.LineId = d.LineId);

  DECLARE @Pos INT = 1, @Max INT = (SELECT ISNULL(MAX(Pos), 0) FROM @In), @LineId INT, @Need BIT, @Was BIT, @Src NVARCHAR(MAX);
  WHILE @Pos <= @Max
  BEGIN
    SELECT @LineId = LineId, @Need = NeedsCheck, @Src = SourceIds, @Was = 0 FROM @In WHERE Pos = @Pos;
    IF @LineId IS NULL
    BEGIN
      INSERT dbo.DialogueLines (SceneId, Speaker, Content, SortOrder, NeedsCheck)
      SELECT @SceneId, Speaker, Content, Pos, NeedsCheck FROM @In WHERE Pos = @Pos;
      SET @LineId = SCOPE_IDENTITY();
    END
    ELSE
    BEGIN
      SELECT @Was = NeedsCheck FROM dbo.DialogueLines WHERE LineId = @LineId;
      UPDATE d SET Speaker = i.Speaker, Content = i.Content, SortOrder = i.Pos, NeedsCheck = i.NeedsCheck, UpdatedAt = SYSUTCDATETIME()
      FROM dbo.DialogueLines d JOIN @In i ON i.LineId = d.LineId WHERE i.Pos = @Pos;
    END
    EXEC dbo.usp_Content_SetSources 'line', @LineId, @Src, @Was, @Need;
    SET @Pos += 1;
  END
  COMMIT;
END
GO

-- @Options: [{ "optionId": 1|null, "content": "...", "isCorrect": true, "nextSceneId": 2|null, "endingId": null, "needsCheck": false, "sourceIds": [] }]
CREATE PROCEDURE dbo.usp_Content_SaveChoicePoint @SceneId INT, @Question NVARCHAR(500), @Options NVARCHAR(MAX) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @ChapterId INT = (SELECT ChapterId FROM dbo.Scenes WHERE SceneId = @SceneId);
  IF @ChapterId IS NULL THROW 50404, 'SCENE_NOT_FOUND', 1;
  DECLARE @In TABLE (Pos INT PRIMARY KEY, OptionId INT, Content NVARCHAR(500), IsCorrect BIT, NextSceneId INT, EndingId INT, NeedsCheck BIT, SourceIds NVARCHAR(MAX));
  INSERT @In
  SELECT CAST(a.[key] AS INT) + 1, o.OptionId, o.Content, ISNULL(o.IsCorrect, 0), o.NextSceneId, o.EndingId, ISNULL(o.NeedsCheck, 0), o.SourceIds
  FROM OPENJSON(@Options) a CROSS APPLY OPENJSON(a.value) WITH (OptionId INT '$.optionId', Content NVARCHAR(500) '$.content',
    IsCorrect BIT '$.isCorrect', NextSceneId INT '$.nextSceneId', EndingId INT '$.endingId', NeedsCheck BIT '$.needsCheck', SourceIds NVARCHAR(MAX) '$.sourceIds' AS JSON) o;

  IF (SELECT COUNT(*) FROM @In) < 2 THROW 50400, 'NEED_TWO_OPTIONS', 1;                       -- BR-09
  IF NOT EXISTS (SELECT 1 FROM @In WHERE IsCorrect = 1) THROW 50400, 'NEED_CORRECT_OPTION', 1; -- BR-09
  IF EXISTS (SELECT 1 FROM @In WHERE IsCorrect = 0 AND EndingId IS NULL) THROW 50400, 'OPTION_TARGET_REQUIRED', 1; -- BR-10
  IF EXISTS (SELECT 1 FROM @In WHERE Content IS NULL OR LEN(Content) = 0) THROW 50400, 'CONTENT_REQUIRED', 1;

  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  IF EXISTS (SELECT 1 FROM @In i WHERE i.NextSceneId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Scenes s WHERE s.SceneId = i.NextSceneId AND s.ChapterId = @ChapterId))
    THROW 50400, 'SCENE_NOT_IN_CHAPTER', 1;
  IF EXISTS (SELECT 1 FROM @In i WHERE i.EndingId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Endings e WHERE e.EndingId = i.EndingId AND e.ChapterId = @ChapterId))
    THROW 50400, 'ENDING_NOT_IN_CHAPTER', 1;

  DECLARE @PointId INT = (SELECT ChoicePointId FROM dbo.ChoicePoints WHERE SceneId = @SceneId);
  IF @PointId IS NULL
  BEGIN
    INSERT dbo.ChoicePoints (SceneId, Question) VALUES (@SceneId, @Question);
    SET @PointId = SCOPE_IDENTITY();
  END
  ELSE UPDATE dbo.ChoicePoints SET Question = @Question, UpdatedAt = SYSUTCDATETIME() WHERE ChoicePointId = @PointId;

  IF EXISTS (SELECT 1 FROM @In i WHERE i.OptionId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Options o WHERE o.OptionId = i.OptionId AND o.ChoicePointId = @PointId))
    THROW 50404, 'OPTION_NOT_FOUND', 1;
  DELETE cs FROM dbo.ContentSources cs JOIN dbo.Options o ON cs.ContentType = 'option' AND cs.ContentId = o.OptionId
  WHERE o.ChoicePointId = @PointId AND NOT EXISTS (SELECT 1 FROM @In i WHERE i.OptionId = o.OptionId);
  DELETE o FROM dbo.Options o WHERE o.ChoicePointId = @PointId AND NOT EXISTS (SELECT 1 FROM @In i WHERE i.OptionId = o.OptionId);

  DECLARE @Pos INT = 1, @Max INT = (SELECT MAX(Pos) FROM @In), @OptionId INT, @Need BIT, @Was BIT, @Src NVARCHAR(MAX);
  WHILE @Pos <= @Max
  BEGIN
    SELECT @OptionId = OptionId, @Need = NeedsCheck, @Src = SourceIds, @Was = 0 FROM @In WHERE Pos = @Pos;
    IF @OptionId IS NULL
    BEGIN
      INSERT dbo.Options (ChoicePointId, Content, SortOrder, IsCorrect, NextSceneId, EndingId, NeedsCheck)
      SELECT @PointId, Content, Pos, IsCorrect, CASE WHEN IsCorrect = 1 THEN NextSceneId END, CASE WHEN IsCorrect = 0 THEN EndingId END, NeedsCheck FROM @In WHERE Pos = @Pos;
      SET @OptionId = SCOPE_IDENTITY();
    END
    ELSE
    BEGIN
      SELECT @Was = NeedsCheck FROM dbo.Options WHERE OptionId = @OptionId;
      UPDATE o SET Content = i.Content, SortOrder = i.Pos, IsCorrect = i.IsCorrect, NeedsCheck = i.NeedsCheck, UpdatedAt = SYSUTCDATETIME(),
        NextSceneId = CASE WHEN i.IsCorrect = 1 THEN i.NextSceneId END, EndingId = CASE WHEN i.IsCorrect = 0 THEN i.EndingId END
      FROM dbo.Options o JOIN @In i ON i.OptionId = o.OptionId WHERE i.Pos = @Pos;
    END
    EXEC dbo.usp_Content_SetSources 'option', @OptionId, @Src, @Was, @Need;
    SET @Pos += 1;
  END
  COMMIT;
  SELECT @PointId AS ChoicePointId;
END
GO

CREATE PROCEDURE dbo.usp_Content_SaveEnding
  @EndingId INT, @ChapterId INT, @Title NVARCHAR(200), @Consequence NVARCHAR(2000), @Explanation NVARCHAR(4000),
  @NeedsCheck BIT, @SourceIds NVARCHAR(MAX)
AS -- @EndingId NULL creates; otherwise @ChapterId is ignored
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @Was BIT = 0;
  BEGIN TRAN;
  IF @EndingId IS NOT NULL
  BEGIN
    SELECT @ChapterId = NULL;
    SELECT @ChapterId = ChapterId, @Was = NeedsCheck FROM dbo.Endings WHERE EndingId = @EndingId;
    IF @ChapterId IS NULL THROW 50404, 'ENDING_NOT_FOUND', 1;
  END
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  IF @EndingId IS NULL
  BEGIN
    INSERT dbo.Endings (ChapterId, Title, Consequence, Explanation, NeedsCheck) VALUES (@ChapterId, @Title, @Consequence, @Explanation, @NeedsCheck);
    SET @EndingId = SCOPE_IDENTITY();
  END
  ELSE
    UPDATE dbo.Endings SET Title = @Title, Consequence = @Consequence, Explanation = @Explanation, NeedsCheck = @NeedsCheck, UpdatedAt = SYSUTCDATETIME()
    WHERE EndingId = @EndingId;
  EXEC dbo.usp_Content_SetSources 'ending', @EndingId, @SourceIds, @Was, @NeedsCheck;
  COMMIT;
  SELECT @EndingId AS EndingId;
END
GO

------------------------------------------------------------------ sources, flags, assets
-- Every place that uses a source, with a label an editor can recognise.
CREATE FUNCTION dbo.fn_ContentLabels() RETURNS TABLE AS RETURN
  SELECT 'chapter' AS ContentType, ChapterId AS ContentId, ChapterId, NeedsCheck, N'Giới thiệu, tóm tắt chương: ' + Title AS Label FROM dbo.Chapters
  UNION ALL SELECT 'scene', SceneId, ChapterId, NeedsCheck, N'Cảnh: ' + Title FROM dbo.Scenes
  UNION ALL SELECT 'line', l.LineId, s.ChapterId, l.NeedsCheck, N'Lời thoại (' + s.Title + N'): ' + LEFT(l.Content, 80) FROM dbo.DialogueLines l JOIN dbo.Scenes s ON s.SceneId = l.SceneId
  UNION ALL SELECT 'option', o.OptionId, s.ChapterId, o.NeedsCheck, N'Phương án (' + s.Title + N'): ' + LEFT(o.Content, 80)
    FROM dbo.Options o JOIN dbo.ChoicePoints p ON p.ChoicePointId = o.ChoicePointId JOIN dbo.Scenes s ON s.SceneId = p.SceneId
  UNION ALL SELECT 'ending', EndingId, ChapterId, NeedsCheck, N'Kết cục: ' + Title FROM dbo.Endings;
GO

CREATE PROCEDURE dbo.usp_Content_ListSources AS
BEGIN
  SET NOCOUNT ON;
  SELECT s.SourceId, s.Title, s.Author, s.Year, s.PageOrUrl,
    (SELECT COUNT(*) FROM dbo.ContentSources c WHERE c.SourceId = s.SourceId) AS UsageCount
  FROM dbo.Sources s ORDER BY s.Title, s.SourceId;
END
GO

CREATE PROCEDURE dbo.usp_Content_SaveSource
  @SourceId INT, @Title NVARCHAR(300), @Author NVARCHAR(200), @Year NVARCHAR(50), @PageOrUrl NVARCHAR(1000)
AS
BEGIN
  SET NOCOUNT ON;
  IF @SourceId IS NULL
  BEGIN
    INSERT dbo.Sources (Title, Author, Year, PageOrUrl) VALUES (@Title, @Author, @Year, @PageOrUrl);
    SET @SourceId = SCOPE_IDENTITY();
  END
  ELSE
  BEGIN
    UPDATE dbo.Sources SET Title = @Title, Author = @Author, Year = @Year, PageOrUrl = @PageOrUrl, UpdatedAt = SYSUTCDATETIME() WHERE SourceId = @SourceId;
    IF @@ROWCOUNT = 0 THROW 50404, 'SOURCE_NOT_FOUND', 1;
  END
  SELECT @SourceId AS SourceId;
END
GO

-- Rows returned = content still using the source, nothing deleted (US-27 AC2).
CREATE PROCEDURE dbo.usp_Content_DeleteSource @SourceId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  IF NOT EXISTS (SELECT 1 FROM dbo.Sources WITH (UPDLOCK, HOLDLOCK) WHERE SourceId = @SourceId) THROW 50404, 'SOURCE_NOT_FOUND', 1;
  IF NOT EXISTS (SELECT 1 FROM dbo.ContentSources WHERE SourceId = @SourceId)
    DELETE dbo.Sources WHERE SourceId = @SourceId;
  COMMIT;
  SELECT c.ContentType, c.ContentId, l.Label FROM dbo.ContentSources c
  JOIN dbo.fn_ContentLabels() l ON l.ContentType = c.ContentType AND l.ContentId = c.ContentId WHERE c.SourceId = @SourceId;
END
GO

CREATE PROCEDURE dbo.usp_Content_ListNeedsCheck @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  SELECT l.ContentType, l.ContentId, l.ChapterId, c.Title AS ChapterTitle, l.Label
  FROM dbo.fn_ContentLabels() l JOIN dbo.Chapters c ON c.ChapterId = l.ChapterId
  WHERE l.NeedsCheck = 1 AND (@ChapterId IS NULL OR l.ChapterId = @ChapterId) ORDER BY c.SortOrder, l.ContentType, l.ContentId;
END
GO

CREATE PROCEDURE dbo.usp_Content_ListAssets AS
BEGIN
  SET NOCOUNT ON;
  SELECT AssetId, Name, Type, SizeBytes, Path FROM dbo.Assets ORDER BY Name;
END
GO

CREATE PROCEDURE dbo.usp_Content_RegisterAsset @Name NVARCHAR(200), @Type VARCHAR(20), @SizeBytes INT, @Path NVARCHAR(400) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  UPDATE dbo.Assets WITH (UPDLOCK, HOLDLOCK) SET Name = @Name, Type = @Type, SizeBytes = @SizeBytes, UpdatedAt = SYSUTCDATETIME() WHERE Path = @Path;
  IF @@ROWCOUNT = 0 INSERT dbo.Assets (Name, Type, SizeBytes, Path) VALUES (@Name, @Type, @SizeBytes, @Path);
  COMMIT;
  SELECT AssetId FROM dbo.Assets WHERE Path = @Path;
END
GO

------------------------------------------------------------------ publishing (US-68)
-- Level 'error' blocks publishing. Level 'warning' is advice from the full check.
CREATE FUNCTION dbo.fn_ChapterIssues(@ChapterId INT) RETURNS TABLE AS RETURN
  WITH Reach AS (
    SELECT StartSceneId AS SceneId, 0 AS Depth FROM dbo.Chapters WHERE ChapterId = @ChapterId AND StartSceneId IS NOT NULL
    UNION ALL
    SELECT o.NextSceneId, r.Depth + 1 FROM Reach r
    JOIN dbo.ChoicePoints p ON p.SceneId = r.SceneId JOIN dbo.Options o ON o.ChoicePointId = p.ChoicePointId
    WHERE o.NextSceneId IS NOT NULL AND r.Depth < 12
  )
  SELECT 'error' AS Level, 'NO_START_SCENE' AS Code, 'chapter' AS ContentType, ChapterId AS ContentId, Title AS Label
  FROM dbo.Chapters WHERE ChapterId = @ChapterId AND StartSceneId IS NULL
  UNION ALL SELECT 'error', 'NO_SUMMARY', 'chapter', ChapterId, Title FROM dbo.Chapters WHERE ChapterId = @ChapterId AND LEN(ISNULL(Summary, N'')) = 0
  UNION ALL SELECT 'error', 'SCENE_WITHOUT_CHOICE', 'scene', s.SceneId, s.Title FROM dbo.Scenes s
    WHERE s.ChapterId = @ChapterId AND NOT EXISTS (SELECT 1 FROM dbo.ChoicePoints p WHERE p.SceneId = s.SceneId)
  UNION ALL SELECT 'error', 'NEED_TWO_OPTIONS', 'scene', s.SceneId, s.Title FROM dbo.Scenes s JOIN dbo.ChoicePoints p ON p.SceneId = s.SceneId
    WHERE s.ChapterId = @ChapterId AND (SELECT COUNT(*) FROM dbo.Options o WHERE o.ChoicePointId = p.ChoicePointId) < 2
  UNION ALL SELECT 'error', 'NEED_CORRECT_OPTION', 'scene', s.SceneId, s.Title FROM dbo.Scenes s JOIN dbo.ChoicePoints p ON p.SceneId = s.SceneId
    WHERE s.ChapterId = @ChapterId AND NOT EXISTS (SELECT 1 FROM dbo.Options o WHERE o.ChoicePointId = p.ChoicePointId AND o.IsCorrect = 1)
  UNION ALL SELECT 'error', 'ENDING_WITHOUT_SOURCE', 'ending', e.EndingId, e.Title FROM dbo.Endings e
    WHERE e.ChapterId = @ChapterId AND NOT EXISTS (SELECT 1 FROM dbo.ContentSources c WHERE c.ContentType = 'ending' AND c.ContentId = e.EndingId)
  UNION ALL SELECT 'error', 'NEEDS_CHECK', l.ContentType, l.ContentId, l.Label FROM dbo.fn_ContentLabels() l WHERE l.ChapterId = @ChapterId AND l.NeedsCheck = 1
  UNION ALL SELECT 'error', 'NO_WAY_TO_FINISH', 'chapter', c.ChapterId, c.Title FROM dbo.Chapters c
    WHERE c.ChapterId = @ChapterId AND c.StartSceneId IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM dbo.Scenes s JOIN dbo.ChoicePoints p ON p.SceneId = s.SceneId JOIN dbo.Options o ON o.ChoicePointId = p.ChoicePointId
      WHERE s.ChapterId = c.ChapterId AND o.IsCorrect = 1 AND o.NextSceneId IS NULL)
  UNION ALL SELECT 'warning', 'SCENE_UNREACHABLE', 'scene', s.SceneId, s.Title FROM dbo.Scenes s
    WHERE s.ChapterId = @ChapterId AND s.SceneId NOT IN (SELECT SceneId FROM Reach);
GO

CREATE PROCEDURE dbo.usp_Content_CheckChapter @ChapterId INT AS
BEGIN
  SET NOCOUNT ON;
  IF NOT EXISTS (SELECT 1 FROM dbo.Chapters WHERE ChapterId = @ChapterId) THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  SELECT Level, Code, ContentType, ContentId, Label FROM dbo.fn_ChapterIssues(@ChapterId);
END
GO

-- Error rows returned = the chapter was NOT published.
CREATE PROCEDURE dbo.usp_Content_Publish @ChapterId INT, @UserId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @Issues TABLE (Level VARCHAR(10), Code VARCHAR(40), ContentType VARCHAR(10), ContentId INT, Label NVARCHAR(1200));
  BEGIN TRAN;
  DECLARE @Status VARCHAR(10) = (SELECT Status FROM dbo.Chapters WITH (UPDLOCK, HOLDLOCK) WHERE ChapterId = @ChapterId);
  IF @Status IS NULL THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  IF @Status = 'published' THROW 50409, 'CHAPTER_PUBLISHED', 1;
  INSERT @Issues SELECT Level, Code, ContentType, ContentId, Label FROM dbo.fn_ChapterIssues(@ChapterId) WHERE Level = 'error';
  IF NOT EXISTS (SELECT 1 FROM @Issues)
  BEGIN
    UPDATE dbo.Chapters SET Status = 'published', Visibility = 'open', UpdatedAt = SYSUTCDATETIME() WHERE ChapterId = @ChapterId;
    INSERT dbo.PublishLogs (ChapterId, UserId, Action) VALUES (@ChapterId, @UserId, 'publish');
  END
  COMMIT;
  SELECT Level, Code, ContentType, ContentId, Label FROM @Issues;
END
GO

CREATE PROCEDURE dbo.usp_Content_Unpublish @ChapterId INT, @UserId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  DECLARE @Status VARCHAR(10) = (SELECT Status FROM dbo.Chapters WITH (UPDLOCK, HOLDLOCK) WHERE ChapterId = @ChapterId);
  IF @Status IS NULL THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  IF @Status <> 'published' THROW 50409, 'CHAPTER_NOT_PUBLISHED', 1;
  UPDATE dbo.Chapters SET Status = 'draft', Visibility = 'hidden', UpdatedAt = SYSUTCDATETIME() WHERE ChapterId = @ChapterId;
  INSERT dbo.PublishLogs (ChapterId, UserId, Action) VALUES (@ChapterId, @UserId, 'unpublish');
  COMMIT;
END
GO
