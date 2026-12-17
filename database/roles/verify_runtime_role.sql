-- Run this as the migration/owner login.
-- It creates and removes only uniquely named probe objects.

BEGIN;

GRANT bros_app TO CURRENT_USER WITH INHERIT FALSE;
GRANT bros_app TO CURRENT_USER WITH SET TRUE;

DROP TABLE IF EXISTS public.runtime_role_drop_probe;
CREATE TABLE public.runtime_role_drop_probe (id integer PRIMARY KEY);

SET ROLE bros_app;

DO $$
BEGIN
  BEGIN
    EXECUTE 'CREATE TABLE public.runtime_role_create_probe (id integer)';
    RAISE EXCEPTION 'bros_app unexpectedly created a table';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END;
$$;

DO $$
BEGIN
  BEGIN
    EXECUTE 'DROP TABLE public.runtime_role_drop_probe';
    RAISE EXCEPTION 'bros_app unexpectedly dropped a table';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END;
$$;

DO $$
BEGIN
  BEGIN
    EXECUTE 'UPDATE public.audit_events SET action = action WHERE false';
    RAISE EXCEPTION 'bros_app unexpectedly updated audit_events';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  BEGIN
    EXECUTE 'DELETE FROM public.audit_events WHERE false';
    RAISE EXCEPTION 'bros_app unexpectedly deleted audit_events';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END;
$$;

DO $$
BEGIN
  IF (SELECT rolsuper FROM pg_catalog.pg_roles WHERE rolname = current_user)
     OR (
       EXISTS (
         SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'neon_superuser'
       )
       AND pg_catalog.pg_has_role(current_user, 'neon_superuser', 'MEMBER')
     )
  THEN
    RAISE EXCEPTION 'bros_app is superuser or a neon_superuser member';
  END IF;
END;
$$;

RESET ROLE;
DROP TABLE public.runtime_role_drop_probe;

REVOKE bros_app FROM CURRENT_USER;

DO $$
BEGIN
  RAISE NOTICE 'Runtime role checks passed.';
END;
$$;

COMMIT;

