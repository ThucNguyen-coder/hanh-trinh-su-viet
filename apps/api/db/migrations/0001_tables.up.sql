-- 0001: tables, constraints and indexes (SRS section 7).
-- Times are UTC. Text shown to players is NVARCHAR so Vietnamese is stored exactly.

CREATE TABLE dbo.Users (
  UserId          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
  DisplayName     NVARCHAR(50)      NOT NULL,
  Email           NVARCHAR(254)     NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,          -- BR-01
  PasswordHash    VARCHAR(100)      NOT NULL,                                            -- BR-02 (bcrypt)
  Role            VARCHAR(10)       NOT NULL CONSTRAINT DF_Users_Role DEFAULT 'player',
  IsEmailVerified BIT               NOT NULL CONSTRAINT DF_Users_Verified DEFAULT 0,
  IsLocked        BIT               NOT NULL CONSTRAINT DF_Users_Locked DEFAULT 0,
  ConsentAt       DATETIME2(3)      NULL,
  CreatedAt       DATETIME2(3)      NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt       DATETIME2(3)      NOT NULL CONSTRAINT DF_Users_UpdatedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT CK_Users_Role CHECK (Role IN ('player', 'editor', 'admin'))
);
GO

-- One row per login, so logging out really cancels the JWT (US-06).
CREATE TABLE dbo.Sessions (
  SessionId UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Sessions PRIMARY KEY,
  UserId    INT              NOT NULL CONSTRAINT FK_Sessions_Users REFERENCES dbo.Users (UserId) ON DELETE CASCADE,
  ExpiresAt DATETIME2(3)     NOT NULL,
  RevokedAt DATETIME2(3)     NULL,
  CreatedAt DATETIME2(3)     NOT NULL CONSTRAINT DF_Sessions_CreatedAt DEFAULT SYSUTCDATETIME(),
  INDEX IX_Sessions_UserId (UserId)
);
GO

-- Failed logins are counted per email HASH, not per user, so an unknown email
-- behaves exactly like a known one (US-03 criterion 7, BR-05).
CREATE TABLE dbo.LoginThrottles (
  EmailHash    CHAR(64)     NOT NULL CONSTRAINT PK_LoginThrottles PRIMARY KEY,
  FailedLogins INT          NOT NULL,
  LockedUntil  DATETIME2(3) NULL,
  UpdatedAt    DATETIME2(3) NOT NULL CONSTRAINT DF_LoginThrottles_UpdatedAt DEFAULT SYSUTCDATETIME()
);
GO

-- Only the SHA-256 of a token is stored; the raw token exists only in the email.
CREATE TABLE dbo.EmailTokens (
  TokenId   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EmailTokens PRIMARY KEY,
  UserId    INT               NOT NULL CONSTRAINT FK_EmailTokens_Users REFERENCES dbo.Users (UserId) ON DELETE CASCADE,
  Type      VARCHAR(10)       NOT NULL CONSTRAINT CK_EmailTokens_Type CHECK (Type IN ('verify', 'reset')),
  TokenHash CHAR(64)          NOT NULL CONSTRAINT UQ_EmailTokens_Hash UNIQUE,
  ExpiresAt DATETIME2(3)      NOT NULL,
  UsedAt    DATETIME2(3)      NULL,
  CreatedAt DATETIME2(3)      NOT NULL CONSTRAINT DF_EmailTokens_CreatedAt DEFAULT SYSUTCDATETIME(),
  INDEX IX_EmailTokens_User (UserId, Type)
);
GO

-- The database stores only a path. Type 'scene-json' is a scene built from simple
-- shapes; 'glb' is a real 3D model. Swapping one for the other is a data change.
CREATE TABLE dbo.Assets (
  AssetId   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Assets PRIMARY KEY,
  Name      NVARCHAR(200)     NOT NULL,
  Type      VARCHAR(20)       NOT NULL CONSTRAINT CK_Assets_Type CHECK (Type IN ('scene-json', 'glb')),
  SizeBytes INT               NOT NULL CONSTRAINT CK_Assets_Size CHECK (SizeBytes >= 0),
  Path      NVARCHAR(400)     NOT NULL CONSTRAINT UQ_Assets_Path UNIQUE,
  CreatedAt DATETIME2(3)      NOT NULL CONSTRAINT DF_Assets_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt DATETIME2(3)      NOT NULL CONSTRAINT DF_Assets_UpdatedAt DEFAULT SYSUTCDATETIME()
);
GO

CREATE TABLE dbo.Chapters (
  ChapterId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Chapters PRIMARY KEY,
  Title        NVARCHAR(200)     NOT NULL,
  Description  NVARCHAR(1000)    NOT NULL,
  Era          NVARCHAR(100)     NOT NULL,
  SortOrder    INT               NOT NULL,
  Visibility   VARCHAR(10)       NOT NULL CONSTRAINT DF_Chapters_Visibility DEFAULT 'hidden',
  Status       VARCHAR(10)       NOT NULL CONSTRAINT DF_Chapters_Status DEFAULT 'draft',
  Intro        NVARCHAR(MAX)     NULL,
  Summary      NVARCHAR(MAX)     NULL,
  StartSceneId INT               NULL,
  NeedsCheck   BIT               NOT NULL CONSTRAINT DF_Chapters_NeedsCheck DEFAULT 0,
  CreatedAt    DATETIME2(3)      NOT NULL CONSTRAINT DF_Chapters_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt    DATETIME2(3)      NOT NULL CONSTRAINT DF_Chapters_UpdatedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT CK_Chapters_Visibility CHECK (Visibility IN ('open', 'soon', 'hidden')),
  CONSTRAINT CK_Chapters_Status CHECK (Status IN ('draft', 'pending', 'published')),
  -- US-62 AC2: a chapter that is not published can never be open to players.
  CONSTRAINT CK_Chapters_OpenNeedsPublished CHECK (Visibility <> 'open' OR Status = 'published')
);
GO

CREATE TABLE dbo.Scenes (
  SceneId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Scenes PRIMARY KEY,
  ChapterId  INT               NOT NULL CONSTRAINT FK_Scenes_Chapters REFERENCES dbo.Chapters (ChapterId),
  AssetId    INT               NOT NULL CONSTRAINT FK_Scenes_Assets REFERENCES dbo.Assets (AssetId),
  Title      NVARCHAR(200)     NOT NULL,
  SortOrder  INT               NOT NULL,
  NeedsCheck BIT               NOT NULL CONSTRAINT DF_Scenes_NeedsCheck DEFAULT 0,
  CreatedAt  DATETIME2(3)      NOT NULL CONSTRAINT DF_Scenes_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt  DATETIME2(3)      NOT NULL CONSTRAINT DF_Scenes_UpdatedAt DEFAULT SYSUTCDATETIME(),
  INDEX IX_Scenes_Chapter (ChapterId, SortOrder)
);
GO

ALTER TABLE dbo.Chapters ADD CONSTRAINT FK_Chapters_StartScene
  FOREIGN KEY (StartSceneId) REFERENCES dbo.Scenes (SceneId);
GO

CREATE TABLE dbo.DialogueLines (
  LineId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DialogueLines PRIMARY KEY,
  SceneId    INT               NOT NULL CONSTRAINT FK_DialogueLines_Scenes REFERENCES dbo.Scenes (SceneId) ON DELETE CASCADE,
  Speaker    NVARCHAR(100)     NULL, -- NULL means a caption, not speech
  Content    NVARCHAR(1000)    NOT NULL CONSTRAINT CK_DialogueLines_Content CHECK (LEN(Content) > 0),
  SortOrder  INT               NOT NULL,
  NeedsCheck BIT               NOT NULL CONSTRAINT DF_DialogueLines_NeedsCheck DEFAULT 0,
  CreatedAt  DATETIME2(3)      NOT NULL CONSTRAINT DF_DialogueLines_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt  DATETIME2(3)      NOT NULL CONSTRAINT DF_DialogueLines_UpdatedAt DEFAULT SYSUTCDATETIME(),
  INDEX IX_DialogueLines_Scene (SceneId, SortOrder)
);
GO

CREATE TABLE dbo.Endings (
  EndingId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Endings PRIMARY KEY,
  ChapterId   INT               NOT NULL CONSTRAINT FK_Endings_Chapters REFERENCES dbo.Chapters (ChapterId),
  Title       NVARCHAR(200)     NOT NULL,
  Consequence NVARCHAR(2000)    NOT NULL,
  Explanation NVARCHAR(4000)    NOT NULL CONSTRAINT CK_Endings_Explanation CHECK (LEN(Explanation) > 0),
  NeedsCheck  BIT               NOT NULL CONSTRAINT DF_Endings_NeedsCheck DEFAULT 0,
  CreatedAt   DATETIME2(3)      NOT NULL CONSTRAINT DF_Endings_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt   DATETIME2(3)      NOT NULL CONSTRAINT DF_Endings_UpdatedAt DEFAULT SYSUTCDATETIME(),
  INDEX IX_Endings_Chapter (ChapterId)
);
GO

-- The play flow has exactly one choice point per scene, hence UNIQUE (SceneId).
CREATE TABLE dbo.ChoicePoints (
  ChoicePointId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ChoicePoints PRIMARY KEY,
  SceneId       INT               NOT NULL CONSTRAINT UQ_ChoicePoints_Scene UNIQUE
                                  CONSTRAINT FK_ChoicePoints_Scenes REFERENCES dbo.Scenes (SceneId) ON DELETE CASCADE,
  Question      NVARCHAR(500)     NOT NULL,
  CreatedAt     DATETIME2(3)      NOT NULL CONSTRAINT DF_ChoicePoints_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt     DATETIME2(3)      NOT NULL CONSTRAINT DF_ChoicePoints_UpdatedAt DEFAULT SYSUTCDATETIME()
);
GO

CREATE TABLE dbo.Options (
  OptionId      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Options PRIMARY KEY,
  ChoicePointId INT               NOT NULL CONSTRAINT FK_Options_ChoicePoints REFERENCES dbo.ChoicePoints (ChoicePointId) ON DELETE CASCADE,
  Content       NVARCHAR(500)     NOT NULL,
  SortOrder     INT               NOT NULL,
  IsCorrect     BIT               NOT NULL,
  NextSceneId   INT               NULL CONSTRAINT FK_Options_NextScene REFERENCES dbo.Scenes (SceneId),
  EndingId      INT               NULL CONSTRAINT FK_Options_Endings REFERENCES dbo.Endings (EndingId),
  NeedsCheck    BIT               NOT NULL CONSTRAINT DF_Options_NeedsCheck DEFAULT 0,
  CreatedAt     DATETIME2(3)      NOT NULL CONSTRAINT DF_Options_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt     DATETIME2(3)      NOT NULL CONSTRAINT DF_Options_UpdatedAt DEFAULT SYSUTCDATETIME(),
  -- BR-10: correct -> next scene (NULL = end of chapter); wrong -> an ending.
  CONSTRAINT CK_Options_Target CHECK (
    (IsCorrect = 1 AND EndingId IS NULL) OR (IsCorrect = 0 AND NextSceneId IS NULL AND EndingId IS NOT NULL)
  ),
  INDEX IX_Options_ChoicePoint (ChoicePointId, SortOrder),
  INDEX IX_Options_NextScene (NextSceneId),
  INDEX IX_Options_Ending (EndingId)
);
GO

CREATE TABLE dbo.Sources (
  SourceId  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Sources PRIMARY KEY,
  Title     NVARCHAR(300)     NOT NULL,
  Author    NVARCHAR(200)     NULL,
  Year      NVARCHAR(50)      NULL, -- text: old books are dated like "1697 (bản Chính Hòa)"
  PageOrUrl NVARCHAR(1000)    NOT NULL,
  CreatedAt DATETIME2(3)      NOT NULL CONSTRAINT DF_Sources_CreatedAt DEFAULT SYSUTCDATETIME(),
  UpdatedAt DATETIME2(3)      NOT NULL CONSTRAINT DF_Sources_UpdatedAt DEFAULT SYSUTCDATETIME()
);
GO

-- ContentId points to a different table per ContentType, so there is no foreign
-- key; the procedures that delete content also delete its rows here.
CREATE TABLE dbo.ContentSources (
  SourceId    INT          NOT NULL CONSTRAINT FK_ContentSources_Sources REFERENCES dbo.Sources (SourceId),
  ContentType VARCHAR(10)  NOT NULL CONSTRAINT CK_ContentSources_Type CHECK (ContentType IN ('chapter', 'scene', 'line', 'option', 'ending')),
  ContentId   INT          NOT NULL,
  CreatedAt   DATETIME2(3) NOT NULL CONSTRAINT DF_ContentSources_CreatedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_ContentSources PRIMARY KEY (ContentType, ContentId, SourceId),
  INDEX IX_ContentSources_Source (SourceId)
);
GO

-- SceneId/ChoicePointId have no foreign key on purpose: when an editor deletes
-- content, the save point must survive so the player can be told and relocated.
CREATE TABLE dbo.Progress (
  UserId        INT          NOT NULL CONSTRAINT FK_Progress_Users REFERENCES dbo.Users (UserId) ON DELETE CASCADE,
  ChapterId     INT          NOT NULL CONSTRAINT FK_Progress_Chapters REFERENCES dbo.Chapters (ChapterId),
  SceneId       INT          NULL,
  ChoicePointId INT          NULL, -- NULL until the player reaches the choice point of SceneId
  Status        VARCHAR(10)  NOT NULL CONSTRAINT CK_Progress_Status CHECK (Status IN ('playing', 'completed')),
  RunNo         INT          NOT NULL CONSTRAINT DF_Progress_RunNo DEFAULT 1, -- +1 on each replay
  StartedAt     DATETIME2(3) NOT NULL CONSTRAINT DF_Progress_StartedAt DEFAULT SYSUTCDATETIME(),
  CompletedAt   DATETIME2(3) NULL,
  UpdatedAt     DATETIME2(3) NOT NULL CONSTRAINT DF_Progress_UpdatedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_Progress PRIMARY KEY (UserId, ChapterId) -- BR-14
);
GO

-- History outlives the content it refers to, so only the user is a foreign key.
-- UserId becomes NULL when an account is deleted (anonymous statistics, US-47).
CREATE TABLE dbo.ChoiceLogs (
  LogId         BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ChoiceLogs PRIMARY KEY,
  UserId        INT              NULL CONSTRAINT FK_ChoiceLogs_Users REFERENCES dbo.Users (UserId) ON DELETE SET NULL,
  ChapterId     INT              NOT NULL,
  RunNo         INT              NOT NULL,
  ChoicePointId INT              NOT NULL,
  OptionId      INT              NOT NULL,
  IsCorrect     BIT              NOT NULL,
  EndingId      INT              NULL,
  NextSceneId   INT              NULL,
  RequestKey    UNIQUEIDENTIFIER NOT NULL,
  RetriedAt     DATETIME2(3)     NULL, -- set when the player pressed "Thử lại" (US-17)
  CreatedAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_ChoiceLogs_CreatedAt DEFAULT SYSUTCDATETIME(),
  INDEX IX_ChoiceLogs_UserChapter (UserId, ChapterId, RunNo),
  INDEX IX_ChoiceLogs_ChoicePoint (ChoicePointId)
);
GO

-- BR-15: one request key is recorded once per player, even when sent repeatedly.
CREATE UNIQUE INDEX UQ_ChoiceLogs_RequestKey ON dbo.ChoiceLogs (UserId, RequestKey) WHERE UserId IS NOT NULL;
GO

CREATE TABLE dbo.PublishLogs (
  LogId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PublishLogs PRIMARY KEY,
  ChapterId INT               NOT NULL CONSTRAINT FK_PublishLogs_Chapters REFERENCES dbo.Chapters (ChapterId) ON DELETE CASCADE,
  UserId    INT               NULL CONSTRAINT FK_PublishLogs_Users REFERENCES dbo.Users (UserId) ON DELETE SET NULL,
  Action    VARCHAR(10)       NOT NULL CONSTRAINT CK_PublishLogs_Action CHECK (Action IN ('publish', 'unpublish', 'submit', 'reject')),
  Reason    NVARCHAR(1000)    NULL,
  CreatedAt DATETIME2(3)      NOT NULL CONSTRAINT DF_PublishLogs_CreatedAt DEFAULT SYSUTCDATETIME(),
  INDEX IX_PublishLogs_Chapter (ChapterId, CreatedAt)
);
GO
