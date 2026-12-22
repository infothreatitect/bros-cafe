import { createRequire } from "node:module";
import {
  demoProjectId,
  localEmulatorUrl,
  readDevAccounts,
} from "./lib/dev-accounts.mjs";

const { ACTIONS, ROLE_PERMISSIONS, STAFF_ENDPOINTS } = createRequire(
  import.meta.url,
)("../functions/lib/authorization.js");

// These have permissions planned but no server code yet, so everyone gets 404.
const notBuiltYet = [ACTIONS.qrCreate, ACTIONS.qrRevoke];
// The first request after a start can be slow.
const timeoutMs = 30000;

function expectedStatus(role, endpoint) {
  if (notBuiltYet.includes(endpoint.action)) return 404;
  if (!ROLE_PERMISSIONS[role].includes(endpoint.action)) return 403;
  // Allowed writes and the made-up order id are invalid: 400 proves access without saving.
  return endpoint.method === "GET" && !endpoint.examplePath.includes("order-1") ? 200 : 400;
}

async function request(url, options, name) {
  try {
    return await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new Error(
      `The ${name} emulator did not answer. Run npm run emulators:start first.`,
    );
  }
}

async function signIn(authUrl, account) {
  const response = await request(
    `${authUrl}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: account.email,
        password: account.password,
        returnSecureToken: true,
      }),
    },
    "Auth",
  );
  if (!response.ok) {
    throw new Error(
      `${account.role} could not sign in. Run npm run provision:dev-accounts again.`,
    );
  }
  return (await response.json()).idToken;
}

async function main() {
  const authUrl = localEmulatorUrl(
    process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "127.0.0.1:9099",
    "FIREBASE_AUTH_EMULATOR_HOST",
  );
  const functionsUrl = localEmulatorUrl(
    process.env.FUNCTIONS_EMULATOR_HOST ?? "127.0.0.1:5001",
    "FUNCTIONS_EMULATOR_HOST",
  );
  const apiUrl = `${functionsUrl}/${demoProjectId()}/us-central1/api`;
  const rows = [];

  for (const account of readDevAccounts()) {
    const token = await signIn(authUrl, account);
    for (const endpoint of STAFF_ENDPOINTS) {
      const isWrite = endpoint.method !== "GET";
      const response = await request(
        `${apiUrl}${endpoint.examplePath}`,
        {
          method: endpoint.method,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(isWrite ? { "Content-Type": "application/json" } : {}),
          },
          ...(isWrite ? { body: JSON.stringify({ status: "INVALID" }) } : {}),
        },
        "Functions",
      );
      const expected = expectedStatus(account.role, endpoint);
      rows.push({
        role: account.role,
        request: `${endpoint.method} ${endpoint.examplePath}`,
        expected,
        actual: response.status,
        result: response.status === expected ? "PASS" : "FAIL",
      });
    }
  }

  console.table(rows);
  const failed = rows.filter((row) => row.result === "FAIL").length;
  console.log(
    failed === 0
      ? `PASS: all ${rows.length} role checks are correct.`
      : `FAIL: ${failed} of ${rows.length} role checks are wrong.`,
  );
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
