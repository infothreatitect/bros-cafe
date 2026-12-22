import { randomUUID } from "node:crypto";
import pg from "pg";

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;

async function runCheck(checkName, check) {
  try {
    await check();
    return true;
  } catch {
    console.error(`Check failed: ${checkName}`);
    process.exitCode = 1;
    return false;
  }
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

if (!connectionString) {
  console.error("Check failed: database-url-configured");
  process.exit(1);
}

const requiredPrivileges = [
  ["public.businesses", "SELECT"],
  ["public.outlets", "SELECT"],
  ["public.users", "SELECT"],
  ["public.memberships", "SELECT"],
  ["public.menu_categories", "SELECT"],
  ["public.menu_modifiers", "SELECT"],
  ["public.menu_modifier_links", "SELECT"],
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
  ["public.order_counters", "SELECT"],
  ["public.order_counters", "INSERT"],
  ["public.order_counters", "UPDATE"],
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

let client;
try {
  client = new Client({
    connectionString: normalizeSslMode(connectionString),
    connectionTimeoutMillis: 10000,
    application_name: "bros-cafe-runtime-login-verification",
  });
} catch {
  console.error("Check failed: runtime-client-configured");
  process.exit(1);
}

try {
  if (!await runCheck("connect-runtime-login", () => client.connect())) {
    throw new Error();
  }

  if (!await runCheck("runtime-role-not-superuser", async () => {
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
      throw new Error();
    }
  })) {
    throw new Error();
  }

  const probeName = `runtime_role_create_probe_${randomUUID().replaceAll("-", "")}`;
  if (!await runCheck("deny-create-table", () => assertDenied(
    client,
    `CREATE TABLE public.${quoteIdentifier(probeName)} (id integer)`,
    "42501",
  ))) {
    throw new Error();
  }
  if (!await runCheck("deny-drop-audit-events", () => assertDenied(
    client,
    "DROP TABLE public.audit_events",
    "42501",
  ))) {
    throw new Error();
  }
  if (!await runCheck("deny-update-audit-events", () => assertDenied(
    client,
    "UPDATE public.audit_events SET action = action WHERE false",
    "42501",
  ))) {
    throw new Error();
  }
  if (!await runCheck("deny-delete-audit-events", () => assertDenied(
    client,
    "DELETE FROM public.audit_events WHERE false",
    "42501",
  ))) {
    throw new Error();
  }

  if (!await runCheck("deny-change-payment-amount", () => assertDenied(
    client,
    "UPDATE public.payment_allocations SET amount_minor = amount_minor WHERE false",
    "42501",
  ))) {
    throw new Error();
  }
  await runCheck("allow-undo-payment", () => client.query(
    "UPDATE public.payment_allocations SET allocation_state = allocation_state, undo_reason = undo_reason WHERE false",
  ));

  for (const [tableName, privilege] of requiredPrivileges) {
    await runCheck(
      `privilege-${tableName}-${privilege}`,
      () => assertPrivilege(client, tableName, privilege),
    );
  }

  if (process.exitCode !== 1) {
    console.log("Runtime login verification passed.");
  }
} catch {
  // runCheck already printed the failed check name.
} finally {
  await runCheck("close-runtime-login", () => client.end());
}
