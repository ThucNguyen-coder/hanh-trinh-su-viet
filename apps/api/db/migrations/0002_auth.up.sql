-- 0002: account procedures (M1, M7.1).
-- Error convention for every procedure: THROW 50400|50401|50403|50404|50409, '<CODE>'.
-- The API turns the number into an HTTP status and the code into Vietnamese text.

CREATE PROCEDURE dbo.usp_Health_Check AS
BEGIN
  SET NOCOUNT ON;
  SELECT MAX(version) AS SchemaVersion FROM dbo.schema_migrations;
END
GO

CREATE PROCEDURE dbo.usp_Auth_Register
  @DisplayName NVARCHAR(50), @Email NVARCHAR(254), @PasswordHash VARCHAR(100),
  @ConsentAt DATETIME2(3), @TokenHash CHAR(64), @TokenExpiresAt DATETIME2(3)
AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRY
    BEGIN TRAN;
    INSERT dbo.Users (DisplayName, Email, PasswordHash, ConsentAt)
    VALUES (@DisplayName, @Email, @PasswordHash, @ConsentAt);
    DECLARE @UserId INT = SCOPE_IDENTITY();
    INSERT dbo.EmailTokens (UserId, Type, TokenHash, ExpiresAt) VALUES (@UserId, 'verify', @TokenHash, @TokenExpiresAt);
    COMMIT;
    SELECT @UserId AS UserId;
  END TRY
  BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    -- The UNIQUE constraint decides, so two simultaneous sign-ups cannot both win.
    IF ERROR_NUMBER() IN (2601, 2627) AND ERROR_MESSAGE() LIKE '%UQ_Users_Email%' THROW 50409, 'EMAIL_TAKEN', 1;
    THROW;
  END CATCH
END
GO

CREATE PROCEDURE dbo.usp_Auth_VerifyEmail @TokenHash CHAR(64) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @Used TABLE (UserId INT);
  BEGIN TRAN;
  UPDATE dbo.EmailTokens SET UsedAt = SYSUTCDATETIME()
  OUTPUT inserted.UserId INTO @Used
  WHERE TokenHash = @TokenHash AND Type = 'verify' AND UsedAt IS NULL AND ExpiresAt > SYSUTCDATETIME();
  IF NOT EXISTS (SELECT 1 FROM @Used) THROW 50400, 'TOKEN_INVALID', 1;
  UPDATE u SET IsEmailVerified = 1, UpdatedAt = SYSUTCDATETIME() FROM dbo.Users u JOIN @Used x ON x.UserId = u.UserId;
  COMMIT;
END
GO

-- Creates a new token and cancels older ones. Returns no row when the email is
-- unknown or already verified; the API answers the same way in every case.
CREATE PROCEDURE dbo.usp_Auth_CreateVerifyToken @Email NVARCHAR(254), @TokenHash CHAR(64), @TokenExpiresAt DATETIME2(3) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @UserId INT = (SELECT UserId FROM dbo.Users WHERE Email = @Email AND IsEmailVerified = 0);
  IF @UserId IS NULL RETURN;
  BEGIN TRAN;
  UPDATE dbo.EmailTokens SET UsedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND Type = 'verify' AND UsedAt IS NULL;
  INSERT dbo.EmailTokens (UserId, Type, TokenHash, ExpiresAt) VALUES (@UserId, 'verify', @TokenHash, @TokenExpiresAt);
  COMMIT;
  SELECT UserId, DisplayName, Email FROM dbo.Users WHERE UserId = @UserId;
END
GO

-- First result set: is this email hash throttled? Second: the account, if any.
CREATE PROCEDURE dbo.usp_Auth_GetForLogin @Email NVARCHAR(254), @EmailHash CHAR(64) AS
BEGIN
  SET NOCOUNT ON;
  SELECT CAST(CASE WHEN EXISTS (
    SELECT 1 FROM dbo.LoginThrottles WHERE EmailHash = @EmailHash AND LockedUntil > SYSUTCDATETIME()
  ) THEN 1 ELSE 0 END AS BIT) AS IsThrottled;
  SELECT UserId, DisplayName, Email, PasswordHash, Role, IsEmailVerified, IsLocked FROM dbo.Users WHERE Email = @Email;
END
GO

CREATE PROCEDURE dbo.usp_Auth_RecordFailedLogin @EmailHash CHAR(64), @MaxFailed INT, @LockMinutes INT AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @Now DATETIME2(3) = SYSUTCDATETIME();
  BEGIN TRAN;
  -- An expired lock starts a fresh count.
  UPDATE dbo.LoginThrottles WITH (UPDLOCK, SERIALIZABLE)
  SET FailedLogins = CASE WHEN LockedUntil <= @Now THEN 1 ELSE FailedLogins + 1 END,
      LockedUntil = CASE WHEN LockedUntil > @Now THEN LockedUntil
                         WHEN (CASE WHEN LockedUntil <= @Now THEN 1 ELSE FailedLogins + 1 END) >= @MaxFailed
                         THEN DATEADD(MINUTE, @LockMinutes, @Now) END,
      UpdatedAt = @Now
  WHERE EmailHash = @EmailHash;
  IF @@ROWCOUNT = 0
    INSERT dbo.LoginThrottles (EmailHash, FailedLogins, LockedUntil)
    VALUES (@EmailHash, 1, CASE WHEN @MaxFailed <= 1 THEN DATEADD(MINUTE, @LockMinutes, @Now) END);
  COMMIT;
END
GO

CREATE PROCEDURE dbo.usp_Auth_CreateSession @UserId INT, @SessionId UNIQUEIDENTIFIER, @ExpiresAt DATETIME2(3), @EmailHash CHAR(64) AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  DELETE dbo.LoginThrottles WHERE EmailHash = @EmailHash; -- a correct login resets the counter
  DELETE dbo.Sessions WHERE UserId = @UserId AND ExpiresAt < SYSUTCDATETIME();
  INSERT dbo.Sessions (SessionId, UserId, ExpiresAt) VALUES (@SessionId, @UserId, @ExpiresAt);
  COMMIT;
END
GO

-- BR-07: role and lock state are read again on EVERY request.
CREATE PROCEDURE dbo.usp_Auth_GetSessionUser @SessionId UNIQUEIDENTIFIER, @UserId INT AS
BEGIN
  SET NOCOUNT ON;
  SELECT u.UserId, u.DisplayName, u.Email, u.Role
  FROM dbo.Sessions s JOIN dbo.Users u ON u.UserId = s.UserId
  WHERE s.SessionId = @SessionId AND s.UserId = @UserId AND s.RevokedAt IS NULL AND s.ExpiresAt > SYSUTCDATETIME()
    AND u.IsLocked = 0 AND u.IsEmailVerified = 1;
END
GO

CREATE PROCEDURE dbo.usp_Auth_RevokeSession @SessionId UNIQUEIDENTIFIER AS
BEGIN
  SET NOCOUNT ON;
  UPDATE dbo.Sessions SET RevokedAt = SYSUTCDATETIME() WHERE SessionId = @SessionId AND RevokedAt IS NULL;
END
GO
