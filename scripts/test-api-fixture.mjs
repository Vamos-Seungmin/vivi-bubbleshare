import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { Client } from "pg";

async function unusedPort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

// All DDL and test writes are confined to this random database created by the test.
export async function createFixture() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  if (!process.env.DATABASE_URL)
    throw new Error("Set DATABASE_URL to the local PostgreSQL server.");
  if (!existsSync(".next/BUILD_ID"))
    throw new Error("Build the production server with npm run build first.");
  const original = new URL(process.env.DATABASE_URL);
  const database = "vivi_api_" + randomUUID().replaceAll("-", "");
  const admin = new Client({ connectionString: original.href });
  const scratch = new URL(original);
  scratch.pathname = "/" + database;
  const db = new Client({ connectionString: scratch.href });
  const env = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: scratch.href,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const port = await unusedPort();
  const origin = "http://127.0.0.1:" + port;
  let child;
  let exit;
  let ownsDatabase = false;
  let dbConnected = false;
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    child.kill("SIGTERM");
    const killer = setTimeout(() => child.kill("SIGKILL"), 7000);
    try {
      await exit;
    } finally {
      clearTimeout(killer);
    }
  }
  async function start() {
    let logs = "";
    child = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      { env, stdio: ["ignore", "pipe", "pipe"] },
    );
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        logs = (logs + chunk).slice(-6000);
      });
    exit = once(child, "exit");
    const deadline = Date.now() + 30000;
    while (
      Date.now() < deadline &&
      child.exitCode === null &&
      child.signalCode === null
    ) {
      try {
        if (
          (
            await fetch(origin + "/api/openapi.json", {
              signal: AbortSignal.timeout(1000),
            })
          ).ok
        )
          return;
      } catch {}
      await wait(100);
    }
    throw new Error("Test server did not start: " + logs);
  }
  async function close() {
    try {
      await stop();
    } finally {
      try {
        if (dbConnected) await db.end();
      } finally {
        try {
          if (ownsDatabase)
            await admin.query('DROP DATABASE "' + database + '" WITH (FORCE)');
        } finally {
          await admin.end();
        }
      }
    }
  }
  await admin.connect();
  try {
    await admin.query('CREATE DATABASE "' + database + '"');
    ownsDatabase = true;
    execFileSync("npm", ["run", "db:migrate"], { env, stdio: "pipe" });
    execFileSync("npm", ["run", "db:seed", "--", "--raw-only"], {
      env,
      stdio: "pipe",
    });
    await db.connect();
    dbConnected = true;
    await start();
    return {
      origin,
      db,
      close,
      restart: async () => {
        await stop();
        await start();
      },
    };
  } catch (err) {
    await close();
    throw err;
  }
}
