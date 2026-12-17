import { randomUUID } from "node:crypto";
import pg from "pg";

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL is not configured.");
  process.exit(1);
}

function normalizeSslMode(value) {
  const url = new URL(value);
  const sslMode = url.searchParams.get("sslmode");
  if (["prefer", "require", "verify-ca"].includes(sslMode ?? "")) {
    url.searchParams.set("sslmode", "verify-full");
  }
  return url.toString();
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`;
}

async function assertDenied(client, sql, expectedCode) {
  try {
    await client.query(sql);
  } catch (error) {
    if (
      typeof error === "object"
      && error !== null
      && "code" in error
      && error.code === expectedCode
    ) {
      return;
    }
    throw error;
  }
  throw new Error(`Expected PostgreSQL error ${expectedCode}.`);
}

async function assertPrivilege(client, tableName, privilege) {
  const result = await client.query(
    "SELECT has_table_privilege(current_user, $1, $2) AS allowed",
    [tableName, privilege],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new Error(`Missing ${privilege} privilege on ${tableName}.`);
  }
}

const requiredPrivileges = [
  ["public.businesses", "SELECT"],
  ["public.outlets", "SELECT"],
  ["public.users", "SELECT"],
  ["public.memberships", "SELECT"],
  ["public.menu_categories", "SELECT"],
  ["public.menu_modifiers", "SELECT"],
  ["public.menu_items", "SELECT"],
  ["public.menu_items", "INSERT"],
  ["public.menu_items", "UPDATE"],
  ["public.tables", "SELECT"],
  ["public.tables", "INSERT"],
  ["public.tables", "UPDATE"],
  ["public.qr_tokens", "SELECT"],
  ["public.qr_tokens", "INSERT"],
  ["public.qr_tokens", "UPDATE"],
  ["public.price_quotes", "SELECT"],
  ["public.price_quotes", "INSERT"],
  ["public.price_quotes", "UPDATE"],
  ["public.orders", "SELECT"],
  ["public.orders", "INSERT"],
  ["public.orders", "UPDATE"],
  ["public.kitchen_tickets", "SELECT"],
  ["public.kitchen_tickets", "INSERT"],
  ["public.kitchen_tickets", "UPDATE"],
  ["public.outlet_tax_settings", "SELECT"],
  ["public.outlet_tax_settings", "INSERT"],
  ["public.outlet_tax_settings", "UPDATE"],
  ["public.order_lines", "SELECT"],
  ["public.order_lines", "INSERT"],
  ["public.payment_allocations", "SELECT"],
  ["public.payment_allocations", "INSERT"],
  ["public.kitchen_events", "SELECT"],
  ["public.kitchen_events", "INSERT"],
  ["public.audit_events", "SELECT"],
  ["public.audit_events", "INSERT"],
];

const client = new Client({
  connectionString: normalizeSslMode(connectionString),
  connectionTimeoutMillis: 10000,
  application_name: "bros-cafe-runtime-login-verification",
});

try {
  await client.connect();

  const roleResult = await client.query(`
    SELECT rolsuper,
           EXISTS (
             SELECT 1
             FROM pg_catalog.pg_roles AS target_role
             WHERE target_role.rolname = 'neon_superuser'
               AND pg_catalog.pg_has_role(current_user, target_role.oid, 'MEMBER')
           ) AS is_neon_superuser_member
    FROM pg_catalog.pg_roles
    WHERE rolname = current_user
  `);
  if (
    roleResult.rows[0]?.rolsuper === true
    || roleResult.rows[0]?.is_neon_superuser_member === true
  ) {
    throw new Error("The runtime login is a superuser or neon_superuser member.");
  }

  const probeName = `runtime_role_create_probe_${randomUUID().replaceAll("-", "")}`;
  await assertDenied(
    client,
    `CREATE TABLE public.${quoteIdentifier(probeName)} (id integer)`,
    "42501",
  );
  await assertDenied(client, "DROP TABLE public.audit_events", "42501");
  await assertDenied(
    client,
    "UPDATE public.audit_events SET action = action WHERE false",
    "42501",
  );
  await assertDenied(
    client,
    "DELETE FROM public.audit_events WHERE false",
    "42501",
  );

  for (const [tableName, privilege] of requiredPrivileges) {
    await assertPrivilege(client, tableName, privilege);
  }

  console.log("Runtime login verification passed.");
} catch {
  console.error("Runtime login verification failed.");
  process.exitCode = 1;
} finally {
  await client.end();
}
