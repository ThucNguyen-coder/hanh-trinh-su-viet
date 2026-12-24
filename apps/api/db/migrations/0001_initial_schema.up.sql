-- 0001 initial schema: users, eras, chapters, sources, cards, card_sources
-- Re-runnable: every object is guarded with IF OBJECT_ID(...) IS NULL.
-- Timestamps are UTC (SYSUTCDATETIME). updated_at is set by the stored
-- procedures that modify a row (the API never writes tables directly).

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.users (
    id            INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_users PRIMARY KEY,
    email         NVARCHAR(254)     NOT NULL,
    password_hash NVARCHAR(255)     NOT NULL,
    display_name  NVARCHAR(100)     NOT NULL,
    role          VARCHAR(20)       NOT NULL CONSTRAINT df_users_role DEFAULT 'student',
    created_at    DATETIME2(3)      NOT NULL CONSTRAINT df_users_created_at DEFAULT SYSUTCDATETIME(),
    updated_at    DATETIME2(3)      NOT NULL CONSTRAINT df_users_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT ck_users_role CHECK (role IN ('student', 'teacher', 'admin')),
    CONSTRAINT ck_users_email CHECK (email LIKE '%_@_%')
  );
END
GO

IF OBJECT_ID(N'dbo.eras', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.eras (
    id         INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_eras PRIMARY KEY,
    slug       VARCHAR(100)      NOT NULL,
    name       NVARCHAR(200)     NOT NULL,
    start_year SMALLINT          NOT NULL,
    end_year   SMALLINT          NOT NULL,
    sort_order INT               NOT NULL,
    created_at DATETIME2(3)      NOT NULL CONSTRAINT df_eras_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2(3)      NOT NULL CONSTRAINT df_eras_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT uq_eras_slug UNIQUE (slug),
    CONSTRAINT uq_eras_sort_order UNIQUE (sort_order),
    CONSTRAINT ck_eras_years CHECK (start_year <= end_year)
  );
END
GO

IF OBJECT_ID(N'dbo.chapters', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.chapters (
    id              INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_chapters PRIMARY KEY,
    slug            VARCHAR(100)      NOT NULL,
    era_id          INT               NOT NULL CONSTRAINT fk_chapters_era REFERENCES dbo.eras (id),
    title           NVARCHAR(200)     NOT NULL,
    year_start      SMALLINT          NOT NULL,
    year_end        SMALLINT          NOT NULL,
    mechanic        VARCHAR(50)       NULL,
    mechanic_config NVARCHAR(MAX)     NULL,
    dialogue_root   VARCHAR(100)      NULL,
    tier_cards      VARCHAR(20)       NOT NULL CONSTRAINT df_chapters_tier_cards DEFAULT 'planned',
    tier_roleplay   VARCHAR(20)       NOT NULL CONSTRAINT df_chapters_tier_roleplay DEFAULT 'n/a',
    tier_game3d     VARCHAR(20)       NOT NULL CONSTRAINT df_chapters_tier_game3d DEFAULT 'n/a',
    status          VARCHAR(20)       NOT NULL CONSTRAINT df_chapters_status DEFAULT 'draft',
    created_at      DATETIME2(3)      NOT NULL CONSTRAINT df_chapters_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIME2(3)      NOT NULL CONSTRAINT df_chapters_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT uq_chapters_slug UNIQUE (slug),
    CONSTRAINT ck_chapters_years CHECK (year_start <= year_end),
    CONSTRAINT ck_chapters_mechanic_config CHECK (mechanic_config IS NULL OR ISJSON(mechanic_config) = 1),
    CONSTRAINT ck_chapters_mechanic_pair CHECK ((mechanic IS NULL AND mechanic_config IS NULL) OR (mechanic IS NOT NULL AND mechanic_config IS NOT NULL)),
    CONSTRAINT ck_chapters_tier_cards CHECK (tier_cards IN ('planned', 'prototype', 'done', 'n/a')),
    CONSTRAINT ck_chapters_tier_roleplay CHECK (tier_roleplay IN ('planned', 'prototype', 'done', 'n/a')),
    CONSTRAINT ck_chapters_tier_game3d CHECK (tier_game3d IN ('planned', 'prototype', 'done', 'n/a')),
    CONSTRAINT ck_chapters_status CHECK (status IN ('draft', 'in_review', 'published'))
  );
  CREATE INDEX ix_chapters_era_id ON dbo.chapters (era_id);
END
GO

IF OBJECT_ID(N'dbo.sources', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.sources (
    id         INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_sources PRIMARY KEY,
    title      NVARCHAR(500)     NOT NULL,
    author     NVARCHAR(300)     NULL,
    publisher  NVARCHAR(300)     NULL,
    year       SMALLINT          NULL,
    url        NVARCHAR(2000)    NULL,
    note       NVARCHAR(1000)    NULL,
    created_at DATETIME2(3)      NOT NULL CONSTRAINT df_sources_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2(3)      NOT NULL CONSTRAINT df_sources_updated_at DEFAULT SYSUTCDATETIME()
  );
END
GO

IF OBJECT_ID(N'dbo.cards', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.cards (
    id                 INT IDENTITY(1,1) NOT NULL CONSTRAINT pk_cards PRIMARY KEY,
    slug               VARCHAR(100)      NOT NULL,
    chapter_id         INT               NOT NULL CONSTRAINT fk_cards_chapter REFERENCES dbo.chapters (id),
    type               VARCHAR(20)       NOT NULL,
    title              NVARCHAR(200)     NOT NULL,
    body               NVARCHAR(MAX)     NOT NULL,
    -- Safe default: a new card is unverified until a source is attached and checked.
    needs_verification BIT               NOT NULL CONSTRAINT df_cards_needs_verification DEFAULT 1,
    status             VARCHAR(20)       NOT NULL CONSTRAINT df_cards_status DEFAULT 'draft',
    created_at         DATETIME2(3)      NOT NULL CONSTRAINT df_cards_created_at DEFAULT SYSUTCDATETIME(),
    updated_at         DATETIME2(3)      NOT NULL CONSTRAINT df_cards_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT uq_cards_slug UNIQUE (slug),
    CONSTRAINT ck_cards_type CHECK (type IN ('event', 'person', 'place')),
    CONSTRAINT ck_cards_status CHECK (status IN ('draft', 'in_review', 'published'))
  );
  CREATE INDEX ix_cards_chapter_id ON dbo.cards (chapter_id);
END
GO

IF OBJECT_ID(N'dbo.card_sources', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.card_sources (
    card_id         INT           NOT NULL CONSTRAINT fk_card_sources_card REFERENCES dbo.cards (id) ON DELETE CASCADE,
    source_id       INT           NOT NULL CONSTRAINT fk_card_sources_source REFERENCES dbo.sources (id),
    page_or_locator NVARCHAR(200) NULL,
    created_at      DATETIME2(3)  NOT NULL CONSTRAINT df_card_sources_created_at DEFAULT SYSUTCDATETIME(),
    updated_at      DATETIME2(3)  NOT NULL CONSTRAINT df_card_sources_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_card_sources PRIMARY KEY (card_id, source_id)
  );
  CREATE INDEX ix_card_sources_source_id ON dbo.card_sources (source_id);
END
GO
