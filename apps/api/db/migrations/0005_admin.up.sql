-- 0005: user administration procedures (M6.1, M6.2).

CREATE PROCEDURE dbo.usp_Admin_ListUsers @Search NVARCHAR(100), @Offset INT, @Limit INT AS
BEGIN
  SET NOCOUNT ON;
  -- CHARINDEX instead of LIKE, so % and _ typed by the admin are plain characters.
  SELECT UserId, DisplayName, Email, Role, IsLocked, IsEmailVerified, CreatedAt, COUNT(*) OVER () AS Total
  FROM dbo.Users
  WHERE @Search IS NULL OR CHARINDEX(@Search, Email) > 0 OR CHARINDEX(@Search, DisplayName) > 0
  ORDER BY UserId OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
END
GO

CREATE PROCEDURE dbo.usp_Admin_UpdateUser @ActorId INT, @UserId INT, @IsLocked BIT, @Role VARCHAR(10) AS -- NULL = unchanged
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  BEGIN TRAN;
  -- One admin change at a time, so two admins cannot demote each other at the same moment.
  EXEC sp_getapplock @Resource = 'admin-role-change', @LockMode = 'Exclusive', @LockTimeout = 5000;
  DECLARE @OldRole VARCHAR(10) = (SELECT Role FROM dbo.Users WHERE UserId = @UserId);
  IF @OldRole IS NULL THROW 50404, 'USER_NOT_FOUND', 1;
  IF @IsLocked = 1 AND @UserId = @ActorId THROW 50409, 'CANNOT_LOCK_SELF', 1;
  IF @OldRole = 'admin' AND (@Role <> 'admin' OR @IsLocked = 1)
     AND NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Role = 'admin' AND IsLocked = 0 AND UserId <> @UserId)
    THROW 50409, 'LAST_ADMIN', 1; -- BR-16
  UPDATE dbo.Users SET IsLocked = ISNULL(@IsLocked, IsLocked), Role = ISNULL(@Role, Role), UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId;
  IF @IsLocked = 1 UPDATE dbo.Sessions SET RevokedAt = SYSUTCDATETIME() WHERE UserId = @UserId AND RevokedAt IS NULL;
  COMMIT;
  SELECT UserId, DisplayName, Email, Role, IsLocked, IsEmailVerified, CreatedAt FROM dbo.Users WHERE UserId = @UserId;
END
GO

-- Used only by the seed command to create ready-to-use sample accounts.
CREATE PROCEDURE dbo.usp_Admin_SeedUser @DisplayName NVARCHAR(50), @Email NVARCHAR(254), @PasswordHash VARCHAR(100), @Role VARCHAR(10) AS
BEGIN
  SET NOCOUNT ON;
  IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Email = @Email)
    INSERT dbo.Users (DisplayName, Email, PasswordHash, Role, IsEmailVerified) VALUES (@DisplayName, @Email, @PasswordHash, @Role, 1);
  SELECT UserId FROM dbo.Users WHERE Email = @Email;
END
GO
