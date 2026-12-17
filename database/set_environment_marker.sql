-- Run this in the Neon SQL Editor for the target branch.
-- ALTER DATABASE settings apply to new connections, so reconnect afterwards.
-- To mark the test branch, change the one quoted value below from 'dev' to 'test'.

DO $$
BEGIN
  EXECUTE format(
    'ALTER DATABASE %I SET app.environment = ''dev''',
    current_database()
  );
END;
$$;
