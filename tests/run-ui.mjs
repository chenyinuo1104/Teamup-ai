import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3001",
  ],
  { stdio: ["ignore", "pipe", "inherit"] },
);
try {
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (data) => {
      process.stdout.write(data);
      if (data.toString().includes("Ready")) resolve();
    });
    server.on("exit", (code) => reject(Error("server exited " + code)));
    setTimeout(() => reject(Error("server startup timeout")), 20000).unref();
  });
  const health = await fetch("http://127.0.0.1:3001/api/health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok", service: "TeamUp AI" });
  console.log("PASS actual HTTP GET /api/health");
  if (process.argv.includes("--visual")) await import("./visual-ui.mjs");
  else await import("./migration-ui.mjs");
} finally {
  server.kill();
}
