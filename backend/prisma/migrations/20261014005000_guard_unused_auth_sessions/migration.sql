-- Stop before the legacy migration removes revoked_at if any auth_sessions
-- data exists. Those rows need an explicit migration plan, not silent loss.
DO $$
DECLARE
  has_rows boolean;
BEGIN
  IF to_regclass('public.auth_sessions') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.auth_sessions)' INTO has_rows;
    IF has_rows THEN
      RAISE EXCEPTION 'auth_sessions contains data; reconcile it before continuing Identity migrations';
    END IF;
  END IF;
END $$;
