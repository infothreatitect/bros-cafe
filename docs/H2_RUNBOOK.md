# H2 database runbook

Use this order only for a fresh development reset. Never paste migrations into
the Neon SQL Editor. Migrations are applied only by `npm run db:migrate`, which
records each filename in `schema_migrations`.

## Fresh development reset

1. **Set the development marker**
   - **Neon screen:** SQL Editor, connected to the development branch.
   - **File:** `database/set_environment_marker.sql`.
   - **URL variable:** none. Select the development branch in the Neon screen.
   - Run the file unchanged. It sets `app.environment = 'dev'` for future
     connections. Reconnect or open a new SQL Editor session before the next step.

2. **Reset the development database**
   - **Neon screen:** SQL Editor, using the new development-branch session.
   - **File:** `database/dev-reset.sql`.
   - **URL variable:** none. Select the development branch in the Neon screen.
   - Before running the file, set the reset confirmation in that session:
     `SET app.allow_dev_reset = 'YES_I_UNDERSTAND_DEV_RESET';`
   - The reset is blocked unless both the reset confirmation and
     `app.environment = 'dev'` are present.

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
   - This is the only supported migration command. It records every applied
     filename in `schema_migrations`.

5. **Verify the runtime role**
   - **Neon screen:** SQL Editor, connected to the development branch.
   - **File:** `database/roles/verify_runtime_role.sql`.
   - **URL variable:** none. Select the development branch in the Neon screen.
   - Run it as the migration/owner login.

6. **Provision demo accounts**
   - **Local shell:** Bash.
   - **Command:** `npm run provision:demo-owner -- <uid> <email> "<business name>"`
   - **File:** `scripts/provision-demo-owner.mjs`.
   - **URL variable:** `MIGRATION_DATABASE_URL`.
   - Create the account in the local Firebase Auth Emulator UI first. Repeat the
     command for each demo account.

7. **Create the Neon test branch**
   - **Neon screen:** Console > Branches.
   - **File:** none.
   - **URL variable:** none.
   - Create a branch named `bros-cafe-test` from the development branch. Do not
     use production data.

8. **Set the test marker**
   - **Neon screen:** SQL Editor, connected to `bros-cafe-test`.
   - **File:** `database/set_environment_marker.sql`.
   - **URL variable:** none. Select `bros-cafe-test` in the Neon screen.
   - Change the one quoted value from `'dev'` to `'test'`, run the file, then
     reconnect or open a new SQL Editor session.

The test branch also needs `TEST_DATABASE_URL` and
`TEST_MIGRATION_DATABASE_URL` in the local environment. The database integration
tests refuse to run unless both test URLs differ from the development URLs and
the connected database reports `app.environment = 'test'`.
