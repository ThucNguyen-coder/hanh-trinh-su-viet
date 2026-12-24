-- Reverts 0001: drop tables in reverse dependency order. Re-runnable.
-- WARNING: this deletes all data in these tables.

IF OBJECT_ID(N'dbo.card_sources', N'U') IS NOT NULL DROP TABLE dbo.card_sources;
IF OBJECT_ID(N'dbo.cards', N'U') IS NOT NULL DROP TABLE dbo.cards;
IF OBJECT_ID(N'dbo.sources', N'U') IS NOT NULL DROP TABLE dbo.sources;
IF OBJECT_ID(N'dbo.chapters', N'U') IS NOT NULL DROP TABLE dbo.chapters;
IF OBJECT_ID(N'dbo.eras', N'U') IS NOT NULL DROP TABLE dbo.eras;
IF OBJECT_ID(N'dbo.users', N'U') IS NOT NULL DROP TABLE dbo.users;
GO
