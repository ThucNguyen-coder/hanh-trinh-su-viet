-- Reverts 0001. WARNING: deletes all data.
ALTER TABLE dbo.Chapters DROP CONSTRAINT FK_Chapters_StartScene;
DROP TABLE dbo.PublishLogs, dbo.ChoiceLogs, dbo.Progress, dbo.ContentSources, dbo.Sources,
  dbo.Options, dbo.ChoicePoints, dbo.Endings, dbo.DialogueLines, dbo.Scenes, dbo.Chapters,
  dbo.Assets, dbo.EmailTokens, dbo.LoginThrottles, dbo.Sessions, dbo.Users;
GO
