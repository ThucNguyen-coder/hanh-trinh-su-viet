-- Used by GET /api/v1/health to prove the API can reach the database
-- through a stored procedure. Reports which migration version is applied.
CREATE OR ALTER PROCEDURE dbo.usp_health_check
AS
BEGIN
  SET NOCOUNT ON;

  DECLARE @schema_version INT = NULL;
  IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NOT NULL
    SELECT @schema_version = MAX(version) FROM dbo.schema_migrations;

  SELECT
    CAST(1 AS BIT)    AS ok,
    SYSUTCDATETIME()  AS db_time_utc,
    @schema_version   AS schema_version;
END
GO
