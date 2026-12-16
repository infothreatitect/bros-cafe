import { readFileSync } from "node:fs";

export function readDatabaseUrl() {
  let contents;

  try {
    contents = readFileSync(new URL("../../.env", import.meta.url), "utf8");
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

export function normalizeSslMode(connectionString) {
  const connectionUrl = new URL(connectionString);
  const sslMode = connectionUrl.searchParams.get("sslmode");

  if (["prefer", "require", "verify-ca"].includes(sslMode)) {
    connectionUrl.searchParams.set("sslmode", "verify-full");
  }

  return connectionUrl.toString();
}
