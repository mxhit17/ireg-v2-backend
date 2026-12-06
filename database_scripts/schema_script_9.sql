-- =============================================================================
-- schema_script_9.sql — Fast type-ahead for project search
--
-- GET projects/suggestions matches with ILIKE '%term%' on project and builder
-- names. A trigram GIN index lets Postgres use an index for those matches
-- instead of scanning every row as the catalogue grows.
--
-- Optional: the endpoint works without it. Safe to re-run.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_projects_name_trgm
    ON public.projects USING gin (name gin_trgm_ops)
    WHERE (deleted_at IS NULL);

CREATE INDEX IF NOT EXISTS idx_builders_name_trgm
    ON public.builders USING gin (name gin_trgm_ops);

COMMIT;
