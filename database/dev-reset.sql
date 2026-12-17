-- DEVELOPMENT ONLY.
-- This file destroys every table, view, function, and type in schema public.
-- Never run it against the test branch, staging, production, or any database
-- that contains real or important data.

DO $$
BEGIN
  IF current_setting('app.allow_dev_reset', true)
     <> 'YES_I_UNDERSTAND_DEV_RESET'
  THEN
    RAISE EXCEPTION
      'DEV RESET BLOCKED: set app.allow_dev_reset to YES_I_UNDERSTAND_DEV_RESET '
      'only on the DEVELOPMENT database';
  END IF;
END;
$$;

DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT USAGE, CREATE ON SCHEMA public TO public;

