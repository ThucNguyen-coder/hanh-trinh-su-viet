-- 0009: guest trial, collection of endings, public source list (US-05, US-19, US-63).

-- The trial is the first scene of the first open chapter. Nothing is written.
CREATE FUNCTION dbo.fn_TrialChapterId() RETURNS INT AS
BEGIN
  RETURN (SELECT TOP 1 ChapterId FROM dbo.Chapters WHERE Status = 'published' AND Visibility = 'open' ORDER BY SortOrder, ChapterId);
END
GO

CREATE PROCEDURE dbo.usp_Play_GetTrial AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @ChapterId INT = dbo.fn_TrialChapterId();
  IF @ChapterId IS NULL THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  SELECT ChapterId, Title, Description, Era, Intro, dbo.fn_SourcesJson('chapter', ChapterId) AS SourcesJson,
    dbo.fn_SceneJson(StartSceneId) AS SceneJson FROM dbo.Chapters WHERE ChapterId = @ChapterId;
END
GO

-- Only the trial scene is graded here, so guests cannot look up the rest of the chapter.
CREATE PROCEDURE dbo.usp_Play_AnswerTrial @OptionId INT AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @Correct BIT, @Ending INT;
  SELECT @Correct = o.IsCorrect, @Ending = o.EndingId
  FROM dbo.Options o JOIN dbo.ChoicePoints p ON p.ChoicePointId = o.ChoicePointId JOIN dbo.Chapters c ON c.StartSceneId = p.SceneId
  WHERE o.OptionId = @OptionId AND c.ChapterId = dbo.fn_TrialChapterId();
  IF @Correct IS NULL THROW 50400, 'OPTION_INVALID', 1;
  SELECT @Correct AS IsCorrect, dbo.fn_EndingJson(@Ending) AS EndingJson;
END
GO

-- Endings not met yet come without id and title (US-19 criterion 2).
CREATE PROCEDURE dbo.usp_Play_ListEndings @UserId INT AS
BEGIN
  SET NOCOUNT ON;
  SELECT c.ChapterId, c.Title AS ChapterTitle, CASE WHEN m.Met = 1 THEN e.EndingId END AS EndingId, CASE WHEN m.Met = 1 THEN e.Title END AS Title
  FROM dbo.Endings e JOIN dbo.Chapters c ON c.ChapterId = e.ChapterId
  CROSS APPLY (SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.ChoiceLogs g WHERE g.UserId = @UserId AND g.EndingId = e.EndingId) THEN 1 ELSE 0 END AS Met) m
  WHERE c.Status = 'published' AND c.Visibility = 'open' ORDER BY c.SortOrder, c.ChapterId, e.EndingId;
END
GO

CREATE PROCEDURE dbo.usp_Play_GetEnding @UserId INT, @EndingId INT AS
BEGIN
  SET NOCOUNT ON;
  IF NOT EXISTS (SELECT 1 FROM dbo.Endings e JOIN dbo.Chapters c ON c.ChapterId = e.ChapterId
                 JOIN dbo.ChoiceLogs g ON g.EndingId = e.EndingId AND g.UserId = @UserId
                 WHERE e.EndingId = @EndingId AND c.Status = 'published' AND c.Visibility = 'open')
    THROW 50404, 'ENDING_NOT_FOUND', 1; -- the same answer for "locked" and "does not exist"
  SELECT dbo.fn_EndingJson(@EndingId) AS Json;
END
GO

CREATE PROCEDURE dbo.usp_Play_ListSources AS
BEGIN
  SET NOCOUNT ON;
  SELECT s.SourceId, s.Title, s.Author, s.Year, s.PageOrUrl FROM dbo.Sources s
  WHERE EXISTS (SELECT 1 FROM dbo.ContentSources cs
                JOIN dbo.fn_ContentLabels() l ON l.ContentType = cs.ContentType AND l.ContentId = cs.ContentId
                JOIN dbo.Chapters c ON c.ChapterId = l.ChapterId
                WHERE cs.SourceId = s.SourceId AND c.Status = 'published' AND c.Visibility = 'open')
  ORDER BY s.Title, s.SourceId;
END
GO
