import pg from "pg";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import {
  normalizeSslMode,
  readMigrationDatabaseUrl,
} from "./lib/database-url.mjs";

const { Client } = pg;
const [authUid, email, businessName] = process.argv.slice(2);

if (!authUid || !email || !businessName || businessName.length > 200) {
  console.error("Usage: node scripts/provision-demo-owner.mjs <auth-emulator-uid> <email> <business-name>");
  process.exit(1);
}

async function verifyEmulatorAccount() {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099") {
    throw new Error("Demo provisioning requires the local Auth emulator.");
  }

  let app;
  try {
    app = initializeApp({ projectId: "demo-bros-cafe" }, "demo-owner-provisioning");
    const account = await getAuth(app).getUser(authUid);
    if (account.email !== email) {
      throw new Error("The UID and email do not match a local Auth emulator account.");
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("do not match")) {
      throw error;
    }
    throw new Error("The local Auth emulator account check failed.");
  } finally {
    if (app) {
      await deleteApp(app);
    }
  }
}

await verifyEmulatorAccount();

let client;
let transactionStarted = false;
try {
  client = new Client({
    connectionString: normalizeSslMode(readMigrationDatabaseUrl()),
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  await client.query("BEGIN");
  transactionStarted = true;

  const existingMembership = await client.query(
    `SELECT m.id
     FROM users u
     JOIN memberships m ON m.user_id = u.id
     WHERE u.auth_provider = 'firebase'
       AND u.auth_subject = $1
       AND m.role = 'Business owner'
       AND m.status = 'active'
     LIMIT 1`,
    [authUid],
  );
  if (existingMembership.rowCount > 0) {
    throw new Error("This account already has an active Business owner membership.");
  }

  let business = await client.query(
    "SELECT id FROM businesses ORDER BY created_at LIMIT 1",
  );
  if (business.rowCount === 0) {
    business = await client.query(
      "INSERT INTO businesses (name) VALUES ($1) RETURNING id",
      [businessName],
    );
  }
  const user = await client.query(
    `INSERT INTO users (auth_provider, auth_subject, email)
     VALUES ('firebase', $1, $2)
     ON CONFLICT (auth_provider, auth_subject)
     DO UPDATE SET email = EXCLUDED.email, updated_at = now()
     RETURNING id`,
    [authUid, email],
  );
  const membership = await client.query(
    `INSERT INTO memberships (user_id, business_id, role)
     VALUES ($1, $2, 'Business owner')
     RETURNING id`,
    [user.rows[0].id, business.rows[0].id],
  );
  await client.query(
    `INSERT INTO audit_events
       (actor_user_id, business_id, action, entity_type, entity_id, reason, metadata)
     VALUES ($1, $2, 'staff.membership.created', 'membership', $3,
             'Demo Business owner provisioning', '{}'::jsonb)`,
    [user.rows[0].id, business.rows[0].id, membership.rows[0].id],
  );

  await client.query("COMMIT");
  transactionStarted = false;
  console.log("Demo Business owner membership created.");
} catch {
  if (client && transactionStarted) {
    try {
      await client.query("ROLLBACK");
    } catch {
      console.error("Database rollback failed.");
    }
  }
  console.error("Demo staff provisioning failed. No connection details were printed.");
  process.exitCode = 1;
} finally {
  if (client) {
    await client.end();
  }
}
