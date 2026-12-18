import { randomBytes } from "node:crypto";
import { chmod, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  normalizeSslMode,
  readMigrationDatabaseUrl,
} from "./lib/database-url.mjs";

const { Client } = pg;
const projectId = process.env.GCLOUD_PROJECT ?? "demo-bros-cafe";
const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const passwordFile = fileURLToPath(
  new URL("../.dev-accounts.local", import.meta.url),
);

const accounts = [
  {
    email: "owner@test.local",
    displayName: "Business owner",
    role: "Business owner",
    outletScoped: false,
  },
  {
    email: "manager@test.local",
    displayName: "Outlet manager",
    role: "Outlet manager",
    outletScoped: true,
  },
  {
    email: "cashier@test.local",
    displayName: "Cashier",
    role: "Cashier",
    outletScoped: true,
  },
  {
    email: "kitchen@test.local",
    displayName: "Kitchen staff",
    role: "Kitchen staff",
    outletScoped: true,
  },
];

function requireSafeLocalEnvironment() {
  if (!emulatorHost) {
    throw new Error("FIREBASE_AUTH_EMULATOR_HOST must be set.");
  }
  if (!projectId.startsWith("demo-")) {
    throw new Error("The Firebase project id must start with demo-. ");
  }
}

function generatePassword() {
  return randomBytes(18).toString("base64url");
}

async function provisionAuthAccounts() {
  const app = initializeApp({ projectId }, "dev-account-seeding");
  const auth = getAuth(app);
  const provisioned = [];

  try {
    for (const account of accounts) {
      const password = generatePassword();
      let user;
      try {
        user = await auth.getUserByEmail(account.email);
        await auth.updateUser(user.uid, {
          password,
          displayName: account.displayName,
        });
      } catch (error) {
        if (
          typeof error !== "object"
          || error === null
          || !("code" in error)
          || error.code !== "auth/user-not-found"
        ) {
          throw error;
        }
        user = await auth.createUser({
          email: account.email,
          password,
          displayName: account.displayName,
        });
      }
      provisioned.push({ ...account, uid: user.uid, password });
    }
    return provisioned;
  } finally {
    await deleteApp(app);
  }
}

async function provisionDatabaseAccounts(provisioned) {
  const client = new Client({
    connectionString: normalizeSslMode(readMigrationDatabaseUrl()),
    connectionTimeoutMillis: 10000,
  });
  let transactionStarted = false;

  try {
    await client.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    const demo = await client.query(
      `SELECT b.id AS business_id, o.id AS outlet_id
       FROM businesses b
       JOIN outlets o ON o.business_id = b.id
       WHERE b.name = 'Bro''s Cafe Demo'
         AND b.status = 'active'
         AND o.name = 'Main Cafe'
         AND o.status = 'active'`,
    );
    if (demo.rowCount !== 1) {
      throw new Error("Expected one active demo business and outlet.");
    }

    const businessId = demo.rows[0].business_id;
    const outletId = demo.rows[0].outlet_id;
    for (const account of provisioned) {
      const user = await client.query(
        `INSERT INTO users (auth_provider, auth_subject, email, status)
         VALUES ('firebase', $1, $2, 'active')
         ON CONFLICT (auth_provider, auth_subject)
         DO UPDATE SET email = EXCLUDED.email,
                       status = 'active',
                       updated_at = now()
         RETURNING id`,
        [account.uid, account.email],
      );
      const userId = user.rows[0].id;

      await client.query(
        `UPDATE memberships
         SET status = 'inactive'
         WHERE user_id = $1 AND status = 'active'`,
        [userId],
      );

      const membership = await client.query(
        `WITH existing AS (
           SELECT id
           FROM memberships
           WHERE user_id = $1
             AND role = $4
             AND business_id = $2
             AND outlet_id IS NOT DISTINCT FROM $3
           ORDER BY created_at
           LIMIT 1
         ),
         reactivated AS (
           UPDATE memberships
           SET status = 'active'
           WHERE id = (SELECT id FROM existing)
           RETURNING id
         ),
         created AS (
           INSERT INTO memberships (
             user_id, business_id, outlet_id, role, status
           )
           SELECT $1, $2, $3, $4, 'active'
           WHERE NOT EXISTS (SELECT 1 FROM reactivated)
           RETURNING id
         )
         SELECT id FROM reactivated
         UNION ALL
         SELECT id FROM created`,
        [
          userId,
          businessId,
          account.outletScoped ? outletId : null,
          account.role,
        ],
      );

      await client.query(
        `INSERT INTO audit_events (
           actor_user_id, business_id, outlet_id, action,
           entity_type, entity_id, reason, metadata
         )
         VALUES (
           $1, $2, $3, 'staff.membership.provisioned',
           'membership', $4, 'H3 local account provisioning',
           '{}'::jsonb
         )`,
        [
          userId,
          businessId,
          account.outletScoped ? outletId : null,
          membership.rows[0].id,
        ],
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        console.error("Database rollback failed.");
      }
    }
    throw error;
  } finally {
    await client.end();
  }
}

async function writePasswordFile(provisioned) {
  const contents = {
    accounts: provisioned.map(({ email, role, password }) => ({
      email,
      role,
      password,
    })),
  };
  await writeFile(passwordFile, `${JSON.stringify(contents, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  await chmod(passwordFile, 0o600);
}

requireSafeLocalEnvironment();

let provisioned;
try {
  provisioned = await provisionAuthAccounts();
  await provisionDatabaseAccounts(provisioned);
  await writePasswordFile(provisioned);
  console.log("Local test accounts provisioned.");
} catch {
  console.error(
    "Local account provisioning failed. No connection details or passwords were printed.",
  );
  process.exitCode = 1;
}
