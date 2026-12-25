-- Defence in depth for Supabase. This application never uses Supabase's Data
-- API (PostgREST); all access goes through Prisma as the table owner, which
-- bypasses row level security. Enabling RLS with NO policies therefore changes
-- nothing for the app, but makes every table unreadable to the `anon` and
-- `authenticated` API roles even if the Data API is ever switched on.
--
-- Future tables must be added to this list automatically: the integration test
-- "every public table has row level security enabled" fails CI otherwise.

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  -- These roles exist on Supabase only; plain PostgreSQL (CI, local) skips this.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
  END IF;
END
$$;
