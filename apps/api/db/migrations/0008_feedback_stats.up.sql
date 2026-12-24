-- 0008: player feedback, statistics and support view (US-35, US-46, US-53, US-54).

-- Scene and ending ids have no foreign key: feedback stays readable after the content
-- is deleted. PlaceLabel keeps the names from the moment of writing.
CREATE TABLE dbo.Feedbacks (
  FeedbackId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Feedbacks PRIMARY KEY,
  UserId     INT               NULL CONSTRAINT FK_Feedbacks_Users REFERENCES dbo.Users (UserId) ON DELETE SET NULL,
  Type       VARCHAR(10)       NOT NULL CONSTRAINT CK_Feedbacks_Type CHECK (Type IN ('history', 'display', 'other')),
  Message    NVARCHAR(2000)    NOT NULL CONSTRAINT CK_Feedbacks_Message CHECK (LEN(Message) > 0),
  ChapterId  INT               NOT NULL,
  SceneId    INT               NULL,
  EndingId   INT               NULL,
  PlaceLabel NVARCHAR(450)     NOT NULL,
  Status     VARCHAR(10)       NOT NULL CONSTRAINT DF_Feedbacks_Status DEFAULT 'new'
                               CONSTRAINT CK_Feedbacks_Status CHECK (Status IN ('new', 'processing', 'done')),
  CreatedAt  DATETIME2(3)      NOT NULL CONSTRAINT DF_Feedbacks_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt  DATETIME2(3)      NOT NULL CONSTRAINT DF_Feedbacks_UpdatedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT CK_Feedbacks_Place CHECK ((SceneId IS NULL AND EndingId IS NOT NULL) OR (SceneId IS NOT NULL AND EndingId IS NULL)),
  INDEX IX_Feedbacks_Status (Status, FeedbackId)
);
GO

CREATE PROCEDURE dbo.usp_Feedback_Create
  @UserId INT, @Type VARCHAR(10), @Message NVARCHAR(2000), @SceneId INT, @EndingId INT
AS
BEGIN
  SET NOCOUNT ON;
  INSERT dbo.Feedbacks (UserId, Type, Message, ChapterId, SceneId, EndingId, PlaceLabel)
  SELECT @UserId, @Type, @Message, c.ChapterId, @SceneId, @EndingId, c.Title + N', ' + x.Label
  FROM (SELECT ChapterId, N'cảnh ' + Title AS Label FROM dbo.Scenes WHERE SceneId = @SceneId
        UNION ALL SELECT ChapterId, N'kết cục ' + Title FROM dbo.Endings WHERE EndingId = @EndingId) x
  JOIN dbo.Chapters c ON c.ChapterId = x.ChapterId;
  IF @@ROWCOUNT = 0 THROW 50404, 'NOT_FOUND', 1;
END
GO

CREATE PROCEDURE dbo.usp_Feedback_List @Type VARCHAR(10), @Status VARCHAR(10), @Offset INT, @Limit INT AS
BEGIN
  SET NOCOUNT ON;
  SELECT f.FeedbackId, f.Type, f.Message, f.ChapterId, f.SceneId, f.EndingId, f.PlaceLabel, f.Status, f.CreatedAt, u.DisplayName AS UserName,
    CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.Scenes s WHERE s.SceneId = f.SceneId)
                OR EXISTS (SELECT 1 FROM dbo.Endings e WHERE e.EndingId = f.EndingId) THEN 1 ELSE 0 END AS BIT) AS PlaceExists,
    COUNT(*) OVER () AS Total
  FROM dbo.Feedbacks f LEFT JOIN dbo.Users u ON u.UserId = f.UserId
  WHERE (@Type IS NULL OR f.Type = @Type) AND (@Status IS NULL OR f.Status = @Status)
  ORDER BY f.FeedbackId DESC OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
END
GO

CREATE PROCEDURE dbo.usp_Feedback_SetStatus @FeedbackId INT, @Status VARCHAR(10) AS
BEGIN
  SET NOCOUNT ON;
  UPDATE dbo.Feedbacks SET Status = @Status, UpdatedAt = SYSUTCDATETIME() WHERE FeedbackId = @FeedbackId;
  IF @@ROWCOUNT = 0 THROW 50404, 'NOT_FOUND', 1;
END
GO

-- Raw counts only: the API works out percentages, so nothing divides by zero here (US-35 AC2).
CREATE PROCEDURE dbo.usp_Admin_GetStats AS
BEGIN
  SET NOCOUNT ON;
  SELECT c.ChapterId, c.Title,
    (SELECT COUNT(*) FROM dbo.Progress p WHERE p.ChapterId = c.ChapterId) AS Players,
    -- Somebody who finished once and is playing again still counts as finished.
    (SELECT COUNT(*) FROM dbo.Progress p WHERE p.ChapterId = c.ChapterId AND (p.Status = 'completed' OR EXISTS (
      SELECT 1 FROM dbo.ChoiceLogs g WHERE g.UserId = p.UserId AND g.ChapterId = c.ChapterId AND g.IsCorrect = 1 AND g.NextSceneId IS NULL))) AS Completed
  FROM dbo.Chapters c ORDER BY c.SortOrder, c.ChapterId;
  SELECT s.ChapterId, p.ChoicePointId, s.Title AS SceneTitle, p.Question,
    COUNT(g.LogId) AS Answers, ISNULL(SUM(CASE WHEN g.IsCorrect = 0 THEN 1 ELSE 0 END), 0) AS Wrong
  FROM dbo.ChoicePoints p JOIN dbo.Scenes s ON s.SceneId = p.SceneId LEFT JOIN dbo.ChoiceLogs g ON g.ChoicePointId = p.ChoicePointId
  GROUP BY s.ChapterId, s.SortOrder, s.SceneId, s.Title, p.ChoicePointId, p.Question ORDER BY s.ChapterId, s.SortOrder, s.SceneId;
END
GO

-- Read-only view for support (US-54): the user, each chapter, the latest choices.
CREATE PROCEDURE dbo.usp_Admin_GetUserProgress @UserId INT AS
BEGIN
  SET NOCOUNT ON;
  IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE UserId = @UserId) THROW 50404, 'USER_NOT_FOUND', 1;
  SELECT UserId, DisplayName, Email, Role, IsLocked, IsEmailVerified, CreatedAt FROM dbo.Users WHERE UserId = @UserId;
  SELECT p.ChapterId, c.Title, p.Status, p.RunNo, s.Title AS SceneTitle, CAST(CASE WHEN p.ChoicePointId IS NULL THEN 0 ELSE 1 END AS BIT) AS AtChoicePoint, p.UpdatedAt
  FROM dbo.Progress p JOIN dbo.Chapters c ON c.ChapterId = p.ChapterId LEFT JOIN dbo.Scenes s ON s.SceneId = p.SceneId
  WHERE p.UserId = @UserId ORDER BY p.UpdatedAt DESC;
  SELECT TOP 20 g.CreatedAt, c.Title AS ChapterTitle, p.Question, o.Content AS OptionContent, g.IsCorrect
  FROM dbo.ChoiceLogs g LEFT JOIN dbo.Chapters c ON c.ChapterId = g.ChapterId
    LEFT JOIN dbo.ChoicePoints p ON p.ChoicePointId = g.ChoicePointId LEFT JOIN dbo.Options o ON o.OptionId = g.OptionId
  WHERE g.UserId = @UserId ORDER BY g.LogId DESC;
END
GO
