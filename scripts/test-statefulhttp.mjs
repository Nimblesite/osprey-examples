// Live loopback HTTP E2E check for statefulhttp/server.osp under GC and ARC [EXAMPLES-SUITE]:
// starts each compiled server, drives a table of GET/POST requests and asserts every status,
// body, counter and persisted /tmp/osprey_tasks.db snapshot.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stop } from "../src/osprey/examples/cms/tests/fixture.mjs";
import { call as journeyCall, listening } from "./http-journey.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const out = path.join(root, "target/statefulhttp");
const serverSource = path.join(root, "src/osprey/examples/statefulhttp/server.osp");
const PORT = 8080;
const DB = "/tmp/osprey_tasks.db";
const LOG = "/tmp/osprey_server.log";
const EXPECTED_TASKS = "#1 Ship three-phase CI\n#2 Verify ARC memory safety\n";
const EXCHANGE = [
  ["GET", "/stats", "", 200, "requests=2 tasks=0\n"],
  ["POST", "/tasks", "Ship three-phase CI", 201, "created task #1\n"],
  ["POST", "/tasks", "Verify ARC memory safety", 201, "created task #2\n"],
  ["GET", "/", "", 200, EXPECTED_TASKS],
  ["GET", "/stats", "", 200, "requests=6 tasks=2\n"],
];

const call = (method, target, body = "") => journeyCall(PORT, method, target, body).then(({ status, body: text }) => ({ status, body: text }));

const waitListening = (server) => listening("statefulhttp server", server, async () => {
  const res = await call("GET", "/");
  return res.status === 200 ? res : null;
});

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
  const server = spawn(binaryFor(memory), [], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  try {
    const initial = await waitListening(server);
    assert.deepEqual(initial, { status: 200, body: "" }, `[${memory}] initial GET /`);
    for (const [method, route, payload, status, body] of EXCHANGE) {
      assert.deepEqual(await call(method, route, payload), { status, body }, `[${memory}] ${method} ${route}`);
    }
    assert.equal(readFileSync(DB, "utf8"), EXPECTED_TASKS, `[${memory}] persisted snapshot`);
    console.log(`ok statefulhttp [${memory}]: ${EXCHANGE.length + 2} checks passed`);
  } finally {
    await stop(server);
    rmSync(DB, { force: true });
    rmSync(LOG, { force: true });
  }
}

for (const memory of ["gc", "arc"]) await runMemory(memory);
