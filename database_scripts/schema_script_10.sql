-- =============================================================================
-- schema_script_10.sql — Blogs & Articles
--
-- The "blogs" table now holds two kinds of post:
--   BLOG     IREG's own writing (no outside source)
--   ARTICLE  a piece from an online source, credited and linked to the original
--
-- Existing posts that already have a source link become ARTICLEs; the rest stay
-- BLOGs. Safe to re-run: every statement is idempotent, and the backfill only
-- runs when the column is first added.
-- =============================================================================

BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'blog_kind') THEN
        CREATE TYPE public.blog_kind AS ENUM ('BLOG', 'ARTICLE');
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'blogs' AND column_name = 'kind'
    ) THEN
        ALTER TABLE public.blogs
            ADD COLUMN kind public.blog_kind DEFAULT 'BLOG'::public.blog_kind NOT NULL;

        -- One-time backfill: anything credited to an outside source is an article.
        UPDATE public.blogs
        SET kind = 'ARTICLE'::public.blog_kind
        WHERE source_url IS NOT NULL AND length(trim(source_url)) > 0;
    END IF;
END
$$;

-- An article must link to its original source.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_blogs_article_source') THEN
        ALTER TABLE public.blogs
            ADD CONSTRAINT chk_blogs_article_source CHECK (
                kind <> 'ARTICLE'::public.blog_kind
                OR (source_url IS NOT NULL AND length(trim(source_url)) > 0)
            );
    END IF;
END
$$;

-- Public list filtered by kind, newest first.
CREATE INDEX IF NOT EXISTS idx_blogs_kind_published
    ON public.blogs USING btree (kind, status, published_at DESC)
    WHERE (deleted_at IS NULL);

COMMENT ON COLUMN public.blogs.kind IS 'BLOG = IREG''s own post; ARTICLE = from an online source (source_url required).';

COMMIT;
