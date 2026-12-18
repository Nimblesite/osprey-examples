// Live loopback HTTP E2E check for statefulhttp/server.osp under GC and ARC [EXAMPLES-SUITE]:
// starts each compiled server, exercises GET /, GET /stats, POST /tasks across multiple tasks,
// and asserts the HTTP responses, request counters and persisted /tmp/osprey_tasks.db snapshot.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const out = path.join(root, "target/statefulhttp");
const serverSource = path.join(root, "src/osprey/examples/statefulhttp/server.osp");
const PORT = 8080;
const DB = "/tmp/osprey_tasks.db";
const LOG = "/tmp/osprey_server.log";
const MEMORIES = ["gc", "arc"];

function call(method, target, body = "") {
  const payload = Buffer.from(body);
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1", port: PORT, method, path: target, agent: false,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Length": payload.length },
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.setTimeout(10_000, () => req.destroy(new Error(`${method} ${target} timed out`)));
    req.on("error", reject);
    req.end(payload);
  });
}

async function waitListening(server) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(`statefulhttp server exited early (${server.exitCode ?? server.signalCode})`);
    }
    try {
      const res = await call("GET", "/");
      if (res.status === 200) return res;
    } catch {
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  throw new Error(`statefulhttp server did not listen on 127.0.0.1:${PORT}`);
}

function stop(server) {
  return new Promise((resolve) => {
    if (server.exitCode !== null || server.signalCode !== null) return resolve();
    server.once("exit", resolve);
    server.kill();
  });
}

function binaryFor(memory) {
  const prebuilt = process.env[`STATEFULHTTP_BIN_${memory.toUpperCase()}`];
  if (prebuilt) {
    assert.ok(existsSync(prebuilt), `missing cached binary ${prebuilt}`);
    return prebuilt;
  }
  const osprey = process.env.OSPREY;
  assert.ok(osprey, "set OSPREY or STATEFULHTTP_BIN_GC/STATEFULHTTP_BIN_ARC");
  mkdirSync(out, { recursive: true });
  const bin = path.join(out, `server.${memory}`);
  execFileSync(osprey, [serverSource, "--compile", "--warnings-as-errors", "--quiet", `--memory=${memory}`, "-o", bin], { stdio: "pipe" });
  return bin;
}

async function runMemory(memory) {
  rmSync(DB, { force: true });
  rmSync(LOG, { force: true });
  const bin = binaryFor(memory);
  const server = spawn(bin, [], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  try {
    const initial = await waitListening(server);
    assert.equal(initial.status, 200, `[${memory}] initial GET /`);
    assert.equal(initial.body, "", `[${memory}] initial task list empty`);

    const stats1 = await call("GET", "/stats");
    assert.equal(stats1.status, 200, `[${memory}] GET /stats before posts`);
    assert.equal(stats1.body, "requests=2 tasks=0\n", `[${memory}] initial stats`);

    const post1 = await call("POST", "/tasks", "Ship three-phase CI");
    assert.equal(post1.status, 201, `[${memory}] first POST /tasks`);
    assert.equal(post1.body, "created task #1\n", `[${memory}] first task response`);

    const post2 = await call("POST", "/tasks", "Verify ARC memory safety");
    assert.equal(post2.status, 201, `[${memory}] second POST /tasks`);
    assert.equal(post2.body, "created task #2\n", `[${memory}] second task response`);

    const expectedTasks = "#1 Ship three-phase CI\n#2 Verify ARC memory safety\n";
    const listed = await call("GET", "/");
    assert.equal(listed.status, 200, `[${memory}] GET / after posts`);
    assert.equal(listed.body, expectedTasks, `[${memory}] task list matches posted tasks`);

    const stats2 = await call("GET", "/stats");
    assert.equal(stats2.status, 200, `[${memory}] GET /stats after posts`);
    assert.equal(stats2.body, "requests=6 tasks=2\n", `[${memory}] final stats`);

    assert.equal(readFileSync(DB, "utf8"), expectedTasks, `[${memory}] persisted snapshot matches`);
    console.log(`ok statefulhttp [${memory}]: 13 assertions passed`);
  } finally {
    await stop(server);
    rmSync(DB, { force: true });
    rmSync(LOG, { force: true });
  }
}

for (const memory of MEMORIES) await runMemory(memory);
