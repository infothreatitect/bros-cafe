import { readFileSync } from "node:fs";
import pg from "pg";

const { Client } = pg;

function readDatabaseUrl() {
  let contents;

  try {
    contents = readFileSync(new URL("../.env", import.meta.url), "utf8");
  } catch {
    throw new Error("Unable to read .env from the project root.");
  }

  const assignment = contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith("DATABASE_URL="));

  if (!assignment) {
    throw new Error("DATABASE_URL is missing from .env.");
  }

  let value = assignment.slice("DATABASE_URL=".length).trim();
  if (value.length >= 2) {
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value[value.length - 1] === quote) {
      value = value.slice(1, -1);
    }
  }

  if (!value) {
    throw new Error("DATABASE_URL is empty in .env.");
  }

  return value;
}

function safeErrorCode(error) {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    /^[A-Za-z0-9_]+$/.test(error.code)
  ) {
    return error.code;
  }

  return "UNKNOWN";
}

function normalizeSslMode(connectionString) {
  const connectionUrl = new URL(connectionString);
  const sslMode = connectionUrl.searchParams.get("sslmode");

  if (["prefer", "require", "verify-ca"].includes(sslMode)) {
    connectionUrl.searchParams.set("sslmode", "verify-full");
  }

  return connectionUrl.toString();
}

async function checkDatabase() {
  let client;

  try {
    client = new Client({
      connectionString: normalizeSslMode(readDatabaseUrl()),
      connectionTimeoutMillis: 10000,
    });

    await client.connect();
    const result = await client.query("SELECT version() AS server_version");
    const serverVersion = result.rows[0]?.server_version;

    if (typeof serverVersion !== "string") {
      throw new Error("PostgreSQL did not return a server version.");
    }

    console.log("Database connection OK");
    console.log(serverVersion);
  } catch (error) {
    console.error(`Database connection failed (${safeErrorCode(error)}).`);
    process.exitCode = 1;
  } finally {
    if (client) {
      try {
        await client.end();
      } catch (error) {
        console.error(`Database client cleanup failed (${safeErrorCode(error)}).`);
        process.exitCode = 1;
      }
    }
  }
}

await checkDatabase();
