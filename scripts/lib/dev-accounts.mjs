import { readFileSync } from "node:fs";

const accountsFile = new URL("../../.dev-accounts.local", import.meta.url);

// Refuses anything that is not this computer, so test passwords never leave it.
export function localEmulatorUrl(host, variableName) {
  const match = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.exec(host ?? "");
  if (!match) {
    throw new Error(
      `${variableName} must be a local address with a port, for example 127.0.0.1:9099.`,
    );
  }
  return `http://${host}`;
}

export function demoProjectId() {
  const projectId = process.env.GCLOUD_PROJECT ?? "demo-bros-cafe";
  if (!projectId.startsWith("demo-")) {
    throw new Error("The Firebase project id must start with demo-.");
  }
  return projectId;
}

export function readDevAccounts() {
  let accounts;
  try {
    ({ accounts } = JSON.parse(readFileSync(accountsFile, "utf8")));
  } catch {
    throw new Error(
      "Could not read .dev-accounts.local. Run npm run provision:dev-accounts first.",
    );
  }
  if (!Array.isArray(accounts) || accounts.length === 0) {
    throw new Error(
      ".dev-accounts.local has no accounts. Run npm run provision:dev-accounts again.",
    );
  }
  return accounts;
}
