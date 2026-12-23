import pg from "pg";
import { normalizeSslMode, readMigrationDatabaseUrl } from "./database-url.mjs";

// Runs `change(client, outlet)` in one transaction and prints the lines it returns.
// Without --apply the same work runs and is then undone, so the preview is exact.
export async function runOutletChange(auditAction, change, options = ["--apply"]) {
  const args = process.argv.slice(2);
  if (args.some((arg) => !options.includes(arg))) {
    console.error(`Allowed here: ${options.join(" and ")}. Leave out --apply to preview.`);
    process.exitCode = 1;
    return;
  }
  const apply = args.includes("--apply");
  let client;

  try {
    client = new pg.Client({
      connectionString: normalizeSslMode(readMigrationDatabaseUrl()),
      connectionTimeoutMillis: 10000,
    });
    await client.connect();
    await client.query("BEGIN");

    const outlets = await client.query(
      `SELECT o.id AS outlet_id, o.name AS outlet_name,
              b.id AS business_id, b.name AS business_name
       FROM outlets o JOIN businesses b ON b.id = o.business_id
       WHERE o.status = 'active' AND b.status = 'active'
       FOR UPDATE`,
    );
    if (outlets.rowCount !== 1) {
      throw new Error(`Expected one active outlet but found ${outlets.rowCount}.`);
    }

    const outlet = outlets.rows[0];
    const changes = await change(client, outlet);
    if (changes.length > 0) {
      await client.query(
        `INSERT INTO audit_events
           (business_id, outlet_id, action, entity_type, entity_id, metadata)
         VALUES ($1, $2, $3, 'outlet', $4, $5::jsonb)`,
        [
          outlet.business_id,
          outlet.outlet_id,
          auditAction,
          outlet.outlet_id,
          JSON.stringify({ changes }),
        ],
      );
    }
    await client.query(apply ? "COMMIT" : "ROLLBACK");

    for (const line of changes) console.log(`- ${line}`);
    if (changes.length === 0) {
      console.log("Nothing to change. The database already matches.");
    } else if (apply) {
      console.log(`Saved ${changes.length} changes.`);
    } else {
      console.log(
        `Preview only: ${changes.length} changes, nothing saved. Add -- --apply to save them.`,
      );
    }
  } catch (error) {
    // Database errors carry a code and may hold connection details: show the code only.
    const reason = error.code ? `Database error ${error.code}.` : error.message;
    console.error(`Nothing was saved. ${reason}`);
    process.exitCode = 1;
  } finally {
    // Ending the connection also undoes an unfinished transaction.
    await client?.end().catch(() => {});
  }
}
