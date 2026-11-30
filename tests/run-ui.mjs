import { spawn } from "node:child_process";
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
  if (process.argv.includes("--visual")) await import("./visual-ui.mjs");
  else await import("./migration-ui.mjs");
} finally {
  server.kill();
}
