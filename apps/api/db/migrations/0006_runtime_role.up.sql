-- 0006: NFR-04. The API account belongs to this role: it may run procedures and
-- nothing else (no SELECT, no table changes). Ownership chaining lets the
-- procedures reach the tables on its behalf.
IF DATABASE_PRINCIPAL_ID('su_viet_runtime') IS NULL CREATE ROLE su_viet_runtime;
GO
GRANT EXECUTE ON SCHEMA::dbo TO su_viet_runtime;
GO
