-- DEVELOPMENT ONLY.
-- This file destroys every table, view, function, and type in schema public.
-- Never run it against the test branch, staging, production, or any database
-- that contains real or important data.

DO $$
DECLARE
  marker_environment text;
BEGIN
  IF to_regclass('app_meta.branch_config') IS NULL THEN
    RAISE EXCEPTION
      'DEV RESET BLOCKED: app_meta.branch_config is missing';
  END IF;

  SELECT environment
  INTO marker_environment
  FROM app_meta.branch_config
  WHERE singleton = true;

  IF current_setting('app.allow_dev_reset', true)
     IS DISTINCT FROM 'YES_I_UNDERSTAND_DEV_RESET'
     OR marker_environment IS DISTINCT FROM 'dev'
  THEN
    RAISE EXCEPTION
      'DEV RESET BLOCKED: set app.allow_dev_reset to YES_I_UNDERSTAND_DEV_RESET '
      'and set app_meta.branch_config.environment to dev only on the '
      'DEVELOPMENT database';
  END IF;
END;
$$;

DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT USAGE ON SCHEMA public TO public;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

