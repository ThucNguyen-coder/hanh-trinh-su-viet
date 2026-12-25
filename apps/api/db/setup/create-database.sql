-- One-time setup of a database and its application login. Run as sysadmin
-- with sqlcmd variables, so no password is ever stored in this file:
--
--   sqlcmd -S localhost -E -C -i db/setup/create-database.sql -v DB_NAME=su_viet DB_USER=su_viet_app DB_PASSWORD="<strong password>"
--
-- Re-runnable: existing objects are left untouched (the password is not reset).

IF DB_ID(N'$(DB_NAME)') IS NULL
  CREATE DATABASE [$(DB_NAME)] COLLATE Vietnamese_100_CI_AS_SC;
GO

IF SUSER_ID(N'$(DB_USER)') IS NULL
  CREATE LOGIN [$(DB_USER)] WITH PASSWORD = N'$(DB_PASSWORD)', CHECK_POLICY = ON, DEFAULT_DATABASE = [$(DB_NAME)];
GO

USE [$(DB_NAME)];
GO

IF USER_ID(N'$(DB_USER)') IS NULL
  CREATE USER [$(DB_USER)] FOR LOGIN [$(DB_USER)];
GO

-- Local development: one login runs both the migrations and the API.
-- On a shared server run this script for the OWNER login, run the migrations with it
-- (DB_MIGRATION_USER), then run create-runtime-user.sql for the API login.
IF IS_ROLEMEMBER(N'db_owner', N'$(DB_USER)') = 0
  ALTER ROLE db_owner ADD MEMBER [$(DB_USER)];
GO
