-- NFR-04: the account the API uses on a shared server. It may only run procedures.
-- Run as sysadmin AFTER the migrations (they create the role su_viet_runtime):
--
--   sqlcmd -S localhost -E -C -i db/setup/create-runtime-user.sql -v DB_NAME=su_viet DB_USER=su_viet_api DB_PASSWORD="<strong password>"

IF SUSER_ID(N'$(DB_USER)') IS NULL
  CREATE LOGIN [$(DB_USER)] WITH PASSWORD = N'$(DB_PASSWORD)', CHECK_POLICY = ON, DEFAULT_DATABASE = [$(DB_NAME)];
GO

USE [$(DB_NAME)];
GO

IF USER_ID(N'$(DB_USER)') IS NULL
  CREATE USER [$(DB_USER)] FOR LOGIN [$(DB_USER)];
ALTER ROLE su_viet_runtime ADD MEMBER [$(DB_USER)];
GO
