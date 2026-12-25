-- 0007: password reset, profile and account deletion (US-04, US-07, US-47).

-- Returns no row when the email is unknown; the API answers the same way in every case.
CREATE PROCEDURE dbo.usp_Auth_CreateResetToken @Email NVARCHAR(254), @TokenHash CHAR(64), @TokenExpiresAt DATETIME2(3) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @UserId INT = (SELECT UserId FROM dbo.Users WHERE Email = @Email);
  IF @UserId IS NULL RETURN;
  BEGIN TRAN;
  UPDATE dbo.EmailTokens SET UsedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND Type = 'reset' AND UsedAt IS NULL;
  INSERT dbo.EmailTokens (UserId, Type, TokenHash, ExpiresAt) VALUES (@UserId, 'reset', @TokenHash, @TokenExpiresAt);
  COMMIT;
  SELECT DisplayName FROM dbo.Users WHERE UserId = @UserId;
END
GO

-- Lets the page say "this link no longer works" as soon as it opens (US-04 AC2).
CREATE PROCEDURE dbo.usp_Auth_CheckResetToken @TokenHash CHAR(64) AS
BEGIN
  SET NOCOUNT ON;
  IF NOT EXISTS (SELECT 1 FROM dbo.EmailTokens WHERE TokenHash = @TokenHash AND Type = 'reset' AND UsedAt IS NULL AND ExpiresAt > SYSUTCDATETIME())
    THROW 50400, 'TOKEN_INVALID', 1;
END
GO

CREATE PROCEDURE dbo.usp_Auth_ResetPassword @TokenHash CHAR(64), @PasswordHash VARCHAR(100) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @Used TABLE (UserId INT);
  BEGIN TRAN;
  UPDATE dbo.EmailTokens SET UsedAt = SYSUTCDATETIME() OUTPUT inserted.UserId INTO @Used
  WHERE TokenHash = @TokenHash AND Type = 'reset' AND UsedAt IS NULL AND ExpiresAt > SYSUTCDATETIME();
  DECLARE @UserId INT = (SELECT UserId FROM @Used);
  IF @UserId IS NULL THROW 50400, 'TOKEN_INVALID', 1;
  -- Opening a link sent to the address also proves the address belongs to this person.
  UPDATE dbo.Users SET PasswordHash = @PasswordHash, IsEmailVerified = 1, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId;
  -- Whoever knew the old password is thrown out.
  UPDATE dbo.Sessions SET RevokedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND RevokedAt IS NULL;
  COMMIT;
  SELECT Email FROM dbo.Users WHERE UserId = @UserId;
END
GO

CREATE PROCEDURE dbo.usp_Auth_ClearFailedLogins @EmailHash CHAR(64) AS
BEGIN
  SET NOCOUNT ON;
  DELETE dbo.LoginThrottles WHERE EmailHash = @EmailHash;
END
GO

CREATE PROCEDURE dbo.usp_Auth_UpdateProfile @UserId INT, @DisplayName NVARCHAR(50) AS
BEGIN
  SET NOCOUNT ON;
  UPDATE dbo.Users SET DisplayName = @DisplayName, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId;
END
GO

CREATE PROCEDURE dbo.usp_Auth_GetPasswordHash @UserId INT AS
BEGIN
  SET NOCOUNT ON;
  SELECT PasswordHash FROM dbo.Users WHERE UserId = @UserId;
END
GO

-- Other devices must log in again; the one that changed the password stays.
CREATE PROCEDURE dbo.usp_Auth_ChangePassword @UserId INT, @PasswordHash VARCHAR(100), @KeepSessionId UNIQUEIDENTIFIER AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  UPDATE dbo.Users SET PasswordHash = @PasswordHash, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId;
  UPDATE dbo.Sessions SET RevokedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND SessionId <> @KeepSessionId AND RevokedAt IS NULL;
  COMMIT;
END
GO

-- Foreign keys do the rest: sessions, tokens and progress are deleted with the user,
-- choices, feedback and publishing history lose their link to the person (US-47).
CREATE PROCEDURE dbo.usp_Auth_DeleteAccount @UserId INT, @EmailHash CHAR(64) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  EXEC sp_getapplock @Resource = 'admin-role-change', @LockMode = 'Exclusive', @LockTimeout = 5000;
  IF EXISTS (SELECT 1 FROM dbo.Users WHERE UserId = @UserId AND Role = 'admin')
     AND NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Role = 'admin' AND IsLocked = 0 AND UserId <> @UserId)
    THROW 50409, 'LAST_ADMIN', 1; -- BR-16
  DELETE dbo.LoginThrottles WHERE EmailHash = @EmailHash;
  DELETE dbo.Users WHERE UserId = @UserId;
  COMMIT;
END
GO
