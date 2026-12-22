import { readFileSync } from "node:fs";

function readDatabaseUrl(variableName) {
  let contents;

  try {
    contents = readFileSync(new URL("../../.env", import.meta.url), "utf8");
  } catch {
    throw new Error("Unable to read .env from the project root.");
  }

  const assignment = contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith(`${variableName}=`));

  if (!assignment) {
    throw new Error(`${variableName} is missing from .env.`);
  }

  let value = assignment.slice(`${variableName}=`.length).trim();
  if (value.length >= 2) {
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value[value.length - 1] === quote) {
      value = value.slice(1, -1);
    }
  }

  if (!value) {
    throw new Error(`${variableName} is empty in .env.`);
  }

  return value;
}

export function readMigrationDatabaseUrl() {
  return readDatabaseUrl("MIGRATION_DATABASE_URL");
}

export function readTestMigrationDatabaseUrl() {
  return readDatabaseUrl("TEST_MIGRATION_DATABASE_URL");
}

export function normalizeSslMode(connectionString) {
  const connectionUrl = new URL(connectionString);
  const sslMode = connectionUrl.searchParams.get("sslmode");

  if (["prefer", "require", "verify-ca"].includes(sslMode)) {
    connectionUrl.searchParams.set("sslmode", "verify-full");
  }

  return connectionUrl.toString();
}
