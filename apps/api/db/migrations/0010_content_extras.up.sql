-- 0010: review flow, deleting content, managing 3D files (US-29, US-51, US-52).

-- Problems do not stop a submission; they stop the approval (US-29 AC4).
CREATE PROCEDURE dbo.usp_Content_Submit @ChapterId INT, @UserId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  UPDATE dbo.Chapters SET Status = 'pending', UpdatedAt = SYSUTCDATETIME() WHERE ChapterId = @ChapterId;
  INSERT dbo.PublishLogs (ChapterId, UserId, Action) VALUES (@ChapterId, @UserId, 'submit');
  COMMIT;
END
GO

CREATE PROCEDURE dbo.usp_Content_Reject @ChapterId INT, @UserId INT, @Reason NVARCHAR(1000) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  DECLARE @Status VARCHAR(10) = (SELECT Status FROM dbo.Chapters WITH (UPDLOCK, HOLDLOCK) WHERE ChapterId = @ChapterId);
  IF @Status IS NULL THROW 50404, 'CHAPTER_NOT_FOUND', 1;
  IF @Status <> 'pending' THROW 50409, 'CHAPTER_NOT_PENDING', 1;
  UPDATE dbo.Chapters SET Status = 'draft', UpdatedAt = SYSUTCDATETIME() WHERE ChapterId = @ChapterId;
  INSERT dbo.PublishLogs (ChapterId, UserId, Action, Reason) VALUES (@ChapterId, @UserId, 'reject', @Reason);
  COMMIT;
END
GO

-- Only drafts. ChoiceLogs stay, so old statistics are not rewritten.
CREATE PROCEDURE dbo.usp_Content_DeleteChapter @ChapterId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  DELETE cs FROM dbo.ContentSources cs JOIN dbo.fn_ContentLabels() l ON l.ContentType = cs.ContentType AND l.ContentId = cs.ContentId
  WHERE l.ChapterId = @ChapterId;
  UPDATE dbo.Chapters SET StartSceneId = NULL WHERE ChapterId = @ChapterId;
  DELETE p FROM dbo.ChoicePoints p JOIN dbo.Scenes s ON s.SceneId = p.SceneId WHERE s.ChapterId = @ChapterId;
  DELETE dbo.Scenes WHERE ChapterId = @ChapterId;
  DELETE dbo.Endings WHERE ChapterId = @ChapterId;
  DELETE dbo.Progress WHERE ChapterId = @ChapterId;
  DELETE dbo.Chapters WHERE ChapterId = @ChapterId;
  COMMIT;
END
GO

-- Rows returned = options still leading to this ending, nothing deleted (US-51 AC2).
CREATE PROCEDURE dbo.usp_Content_DeleteEnding @EndingId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @ChapterId INT = (SELECT ChapterId FROM dbo.Endings WHERE EndingId = @EndingId);
  IF @ChapterId IS NULL THROW 50404, 'ENDING_NOT_FOUND', 1;
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  IF NOT EXISTS (SELECT 1 FROM dbo.Options WHERE EndingId = @EndingId)
  BEGIN
    DELETE dbo.ContentSources WHERE ContentType = 'ending' AND ContentId = @EndingId;
    DELETE dbo.Endings WHERE EndingId = @EndingId;
  END
  COMMIT;
  SELECT l.ContentType, l.ContentId, l.Label FROM dbo.Options o JOIN dbo.fn_ContentLabels() l ON l.ContentType = 'option' AND l.ContentId = o.OptionId
  WHERE o.EndingId = @EndingId;
END
GO

CREATE PROCEDURE dbo.usp_Content_DeleteChoicePoint @SceneId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @ChapterId INT = (SELECT s.ChapterId FROM dbo.Scenes s JOIN dbo.ChoicePoints p ON p.SceneId = s.SceneId WHERE s.SceneId = @SceneId);
  IF @ChapterId IS NULL THROW 50404, 'CHOICE_POINT_NOT_FOUND', 1;
  BEGIN TRAN;
  EXEC dbo.usp_Content_RequireEditable @ChapterId;
  DELETE cs FROM dbo.ContentSources cs JOIN dbo.Options o ON cs.ContentType = 'option' AND cs.ContentId = o.OptionId
    JOIN dbo.ChoicePoints p ON p.ChoicePointId = o.ChoicePointId WHERE p.SceneId = @SceneId;
  DELETE dbo.ChoicePoints WHERE SceneId = @SceneId;
  COMMIT;
END
GO

CREATE PROCEDURE dbo.usp_Content_RenameAsset @AssetId INT, @Name NVARCHAR(200) AS
BEGIN
  SET NOCOUNT ON;
  UPDATE dbo.Assets SET Name = @Name, UpdatedAt = SYSUTCDATETIME() WHERE AssetId = @AssetId;
  IF @@ROWCOUNT = 0 THROW 50404, 'ASSET_NOT_FOUND', 1;
END
GO

-- First result: scenes still using the file (then nothing is deleted). Second: path of the deleted file.
CREATE PROCEDURE dbo.usp_Content_DeleteAsset @AssetId INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @Deleted TABLE (Path NVARCHAR(400));
  BEGIN TRAN;
  IF NOT EXISTS (SELECT 1 FROM dbo.Assets WITH (UPDLOCK, HOLDLOCK) WHERE AssetId = @AssetId) THROW 50404, 'ASSET_NOT_FOUND', 1;
  IF NOT EXISTS (SELECT 1 FROM dbo.Scenes WHERE AssetId = @AssetId)
    DELETE dbo.Assets OUTPUT deleted.Path INTO @Deleted WHERE AssetId = @AssetId;
  COMMIT;
  SELECT 'scene' AS ContentType, s.SceneId AS ContentId, c.Title + N': ' + s.Title AS Label
  FROM dbo.Scenes s JOIN dbo.Chapters c ON c.ChapterId = s.ChapterId WHERE s.AssetId = @AssetId;
  SELECT Path FROM @Deleted;
END
GO
