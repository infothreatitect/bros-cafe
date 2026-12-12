import pg from "pg";
import { normalizeSslMode, readDatabaseUrl } from "./lib/database-url.mjs";

const { Client } = pg;
const [authUid, email, businessName] = process.argv.slice(2);

if (!authUid || !email || !businessName || businessName.length > 200) {
  console.error("Usage: node scripts/provision-demo-owner.mjs <auth-emulator-uid> <email> <business-name>");
  process.exit(1);
}

async function verifyEmulatorAccount() {
  let response;
  try {
    response = await fetch(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=dummy",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ localId: [authUid] }),
      },
    );
  } catch {
    throw new Error("The local Auth emulator is unavailable.");
  }

  if (!response.ok) {
    throw new Error("The local Auth emulator account check failed.");
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The local Auth emulator returned an invalid response.");
  }

  if (
    typeof data !== "object" ||
    data === null ||
    !Array.isArray(data.users) ||
    !data.users.some(
      (user) =>
        typeof user === "object" &&
        user !== null &&
        user.localId === authUid &&
        user.email === email,
    )
  ) {
    throw new Error("The UID and email do not match a local Auth emulator account.");
  }
}

await verifyEmulatorAccount();

let client;
let transactionStarted = false;
try {
  client = new Client({
    connectionString: normalizeSslMode(readDatabaseUrl()),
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

  const business = await client.query(
    "INSERT INTO businesses (name) VALUES ($1) RETURNING id",
    [businessName],
  );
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
