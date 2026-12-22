import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const dataDirectory = ".firebase/emulator-data";
const hasSavedData = existsSync(
  new URL(`../${dataDirectory}/firebase-export-metadata.json`, import.meta.url),
);

// Importing from a folder with no saved data makes the Firebase CLI stop.
const command = [
  "npx firebase-tools emulators:start",
  "--only auth,functions,hosting",
  "--project demo-bros-cafe",
  `--export-on-exit ${dataDirectory}`,
  ...(hasSavedData ? [`--import ${dataDirectory}`] : []),
].join(" ");

const child = spawn(command, { cwd: projectRoot, shell: true, stdio: "inherit" });

// Ctrl+C reaches the emulators too. Stay alive so they can save their data.
process.on("SIGINT", () => {});
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
