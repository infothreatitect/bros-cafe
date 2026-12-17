import pg from "pg";
import {
  normalizeSslMode,
  readMigrationDatabaseUrl,
} from "./lib/database-url.mjs";

const { Client } = pg;

async function checkDatabase() {
  let client;
  let serverVersion;

  try {
    client = new Client({
      connectionString: normalizeSslMode(readMigrationDatabaseUrl()),
      connectionTimeoutMillis: 10000,
    });

    await client.connect();
    const result = await client.query("SELECT version() AS server_version");
    serverVersion = result.rows[0]?.server_version;

    if (typeof serverVersion !== "string") {
      throw new Error("PostgreSQL did not return a server version.");
    }

    if (client) {
      await client.end();
      client = undefined;
    }
  } catch {
    if (client) {
      try {
        await client.end();
      } catch {
        // Keep all failure output generic.
      }
    }

    console.error("Database connection failed.");
    process.exitCode = 1;
    return;
  }

  console.log("Database connection OK");
  console.log(serverVersion);
}

await checkDatabase();
