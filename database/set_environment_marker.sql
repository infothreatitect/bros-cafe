-- Run this in the Neon SQL Editor for the target branch.
-- To mark the test branch, change the one quoted value below from 'dev' to 'test'.

CREATE SCHEMA IF NOT EXISTS app_meta;

CREATE TABLE IF NOT EXISTS app_meta.branch_config (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  environment text NOT NULL CHECK (environment IN ('dev', 'test'))
);

INSERT INTO app_meta.branch_config (singleton, environment)
VALUES (true, 'dev')
ON CONFLICT (singleton)
DO UPDATE SET environment = EXCLUDED.environment;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'bros_app'
  ) THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON SCHEMA app_meta FROM bros_app';
    EXECUTE 'REVOKE ALL PRIVILEGES ON app_meta.branch_config FROM bros_app';
  END IF;
END;
$$;
