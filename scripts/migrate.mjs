import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  normalizeSslMode,
  readMigrationDatabaseUrl,
  readTestMigrationDatabaseUrl,
} from "./lib/database-url.mjs";

const { Client } = pg;
const useTestBranch = process.argv.includes("--test");
const migrationsDirectory = fileURLToPath(new URL("../migrations/", import.meta.url));
const migrationFiles = readdirSync(migrationsDirectory)
  .filter((file) => /^\d+_[a-z0-9_-]+\.sql$/i.test(file))
  .sort();

if (migrationFiles.length === 0) {
  console.error("No database migrations were found.");
  process.exitCode = 1;
} else {
  let client;
  let appliedCount = 0;

  try {
    client = new Client({
      connectionString: normalizeSslMode(
        useTestBranch ? readTestMigrationDatabaseUrl() : readMigrationDatabaseUrl(),
      ),
      connectionTimeoutMillis: 10000,
    });
    await client.connect();
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    for (const filename of migrationFiles) {
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE filename = $1",
        [filename],
      );
      if (applied.rowCount > 0) {
        continue;
      }

      const sql = readFileSync(join(migrationsDirectory, filename), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (filename) VALUES ($1)",
          [filename],
        );
        await client.query("COMMIT");
        appliedCount += 1;
        console.log(`Applied ${filename}`);
      } catch {
        await client.query("ROLLBACK");
        throw new Error("Migration transaction failed.");
      }
    }
  } catch {
    console.error("Database migration failed. No connection details were printed.");
    process.exitCode = 1;
  } finally {
    if (client) {
      await client.end();
    }
  }

  if (process.exitCode !== 1 && appliedCount === 0) {
    console.log("Database migrations are up to date.");
  }
}
