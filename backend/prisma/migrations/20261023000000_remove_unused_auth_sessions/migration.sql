-- Earlier Identity migrations created auth_sessions, but the live auth flow uses
-- refresh_tokens. Preserve any unexpected session data for manual reconciliation.
DO $$
BEGIN
  IF to_regclass('public.auth_sessions') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.auth_sessions) THEN
    RAISE EXCEPTION 'auth_sessions contains data; reconcile it before removing the unused table';
  END IF;
END $$;

DROP TABLE IF EXISTS public.auth_sessions;
