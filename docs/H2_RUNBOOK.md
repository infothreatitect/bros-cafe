# H2 database runbook

Use this order only for a fresh development reset. Never paste migrations into
the Neon SQL Editor. Migrations are applied only by `npm run db:migrate`, which
records each filename in `schema_migrations`.

## Step 0 — Prepare the local environment

- **Local shell:** Bash.
- **File:** `.env` in the project root.
- Rename the existing `DATABASE_URL=...` entry to
  `MIGRATION_DATABASE_URL=...`.
- Use a **DIRECT (non-pooled)** connection string for
  `MIGRATION_DATABASE_URL`.
- Build the runtime `DATABASE_URL` from the development branch's direct
  connection string, changing the login to `bros_app` and using that role's
  password. Write it to `.env` without printing or pasting the URL.
- Keep `DATABASE_URL` separate from `MIGRATION_DATABASE_URL`. Never commit
  `.env`.

## Fresh development reset

1. **Set the development marker**
   - **Neon screen:** SQL Editor, connected to the development branch.
   - **File:** `database/set_environment_marker.sql`.
   - **URL variable:** none. Select the development branch in the Neon screen.
   - Run the file unchanged. It creates `app_meta.branch_config` and sets
     `environment = 'dev'`. It has no optional `REVOKE` block because
     `bros_app` has no access to `app_meta` by default.

2. **Reset the development database**
   - **Neon screen:** SQL Editor, using the development branch.
   - **File:** `database/dev-reset.sql`.
   - **URL variable:** none. Select the development branch in the Neon screen.
   - Type the reset confirmation inside one transaction in the same SQL Editor
     run:

     ```sql
     BEGIN;
     SET LOCAL app.allow_dev_reset = 'YES_I_UNDERSTAND_DEV_RESET';
     -- Paste the contents of database/dev-reset.sql here.
     COMMIT;
     ```

   - Do not run `SET LOCAL` in a separate run. The guard reads
     `app_meta.branch_config`, fails closed if the table or row is missing, and
     does not alter `app_meta`.

3. **Create the runtime role**
   - **Neon screen:** SQL Editor, connected to the development branch.
   - **File:** `database/roles/runtime_role.sql`.
   - **URL variable:** none. Select the development branch in the Neon screen.
   - Run this file before migrations. It creates or alters `bros_app`, grants
     `CONNECT`, grants schema `USAGE`, and removes schema `CREATE`.

4. **Apply migrations 001-004**
   - **Local shell:** Bash.
   - **Command:** `npm run db:migrate`
   - **File:** the migration runner reads `migrations/001_*.sql` through
     `migrations/004_*.sql`.
   - **URL variable:** `MIGRATION_DATABASE_URL`.
   - Use the **DIRECT (non-pooled)** migration connection string.
   - This is the only supported migration command. It records every applied
     filename in `schema_migrations`.

5. **Verify the runtime login**
   - **Local shell:** Bash.
   - **Command:** `node --env-file=.env scripts/verify-runtime-login.mjs`
   - **URL variable:** `DATABASE_URL`.
   - Run this after migrations. On failure, it prints only the failed check
     name, never connection details or server messages.

6. **Verify the runtime role in SQL**
   - **Neon screen:** SQL Editor, connected to the development branch.
   - **File:** `database/roles/verify_runtime_role.sql`.
   - **URL variable:** none. Select the development branch in the Neon screen.
   - Run it as the migration/owner login.

7. **Skip demo-account provisioning**
   - Do not provision demo accounts during H2. This step is deferred to H3.

8. **Create the Neon test branch**
   - **Neon screen:** Console > Branches.
   - **File:** none.
   - **URL variable:** none.
   - Create a branch named `bros-cafe-test` from the development branch. Do not
     use production data.
   - Store `TEST_DATABASE_URL` and `TEST_MIGRATION_DATABASE_URL` locally.
   - Use **DIRECT (non-pooled)** connection strings for both test URLs.

9. **Set the test marker**
   - **Neon screen:** SQL Editor, connected to `bros-cafe-test`.
   - **File:** `database/set_environment_marker.sql`.
   - **URL variable:** none. Select `bros-cafe-test` in the Neon screen.
   - Change the one quoted value from `'dev'` to `'test'`, then run the file.

The database integration tests use the test migration login to read
`app_meta.branch_config.environment`. They refuse to run unless it says `'test'`,
and they also require the test URLs to differ from the development URLs and
each other.
