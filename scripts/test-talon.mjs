// Live loopback HTTP journey for the Talon Bank server under GC and ARC [EXAMPLES-SUITE]. The server's own
// tour (its golden) only prints status codes; this drives every route after it and pins each status, body
// and header: the refusals in their order, both account-id edges, a withdrawal and a transfer of exactly
// the balance and one cent more, an escaped owner, the preflight, the 50-row activity cap and the hit count.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { tmpdir } from "node:os";
import path from "node:path";
import { call, freePort, listening } from "./http-journey.mjs";

const TOUR_REQUESTS = 12;
const ACTIVITY_CAP = 50;
const EXTRA_DEPOSITS = 40;
const account = (id, owner, cents, balance) => ({ id, owner, cents, balance });
const AMELIA = account(1, "Amelia Chen", 246240, "$2,462.40");
const MARCUS = account(2, "Marcus Webb", 191785, "$1,917.85");
const BO = 'Bo "Q"';
const refused = (why) => [422, { error: why }];
const NO_ENDPOINT = [404, { error: "no such endpoint" }];
const NOT_FOUND = refused("account not found");
const NOT_POSITIVE = refused("amount must be positive");
const NO_FUNDS = refused("insufficient funds");

/** Each request after the tour, in order: method, path, JSON body, then the status and JSON it must answer. */
const EXCHANGE = [
  ["GET", "/api/accounts", null, 200, [AMELIA, MARCUS, account(3, "Priya Sharma", 360000, "$3,600.00")]],
  ["GET", "/nope", null, ...NO_ENDPOINT],
  ["POST", "/api/nope", {}, ...NO_ENDPOINT],
  ["DELETE", "/api/accounts", null, ...NO_ENDPOINT],
  ["POST", "/api/accounts", { name: "   " }, ...refused("owner name required")],
  ["POST", "/api/accounts", {}, ...refused("owner name required")],
  ["POST", "/api/accounts", { name: ` ${BO} ` }, 201, account(4, BO, 0, "$0.00")],
  ["POST", "/api/deposit", { account: 0, cents: 5, note: "n" }, ...NOT_FOUND],
  ["POST", "/api/deposit", { account: 5, cents: 5, note: "n" }, ...NOT_FOUND],
  ["POST", "/api/deposit", { account: 4, cents: 1, note: "first cent" }, 200, account(4, BO, 1, "$0.01")],
  ["POST", "/api/deposit", { account: 4, cents: 0, note: "n" }, ...NOT_POSITIVE],
  ["POST", "/api/deposit", { account: 9, cents: -5, note: "n" }, ...NOT_POSITIVE],
  ["POST", "/api/withdraw", { account: 4, cents: 1, note: "all of it" }, 200, account(4, BO, 0, "$0.00")],
  ["POST", "/api/withdraw", { account: 4, cents: 1, note: "one more" }, ...NO_FUNDS],
  ["POST", "/api/withdraw", { account: 5, cents: 1, note: "n" }, ...NOT_FOUND],
  ["POST", "/api/transfer", { from: 1, to: 1, cents: 5, note: "n" }, ...refused("accounts must be different")],
  ["POST", "/api/transfer", { from: 1, to: 9, cents: 5, note: "n" }, ...NOT_FOUND],
  ["POST", "/api/transfer", { from: 9, to: 1, cents: 5, note: "n" }, ...NOT_FOUND],
  ["POST", "/api/transfer", { from: 3, to: 4, cents: 360000, note: "everything" }, 200,
    [account(3, "Priya Sharma", 0, "$0.00"), account(4, BO, 360000, "$3,600.00")]],
  ["POST", "/api/transfer", { from: 3, to: 4, cents: 1, note: "one more" }, ...NO_FUNDS],
  ["POST", "/api/transfer", { from: 1, to: 2, cents: 0, note: "n" }, ...NOT_POSITIVE],
  ["GET", "/api/accounts", null, 200, [AMELIA, MARCUS, account(3, "Priya Sharma", 0, "$0.00"), account(4, BO, 360000, "$3,600.00")]],
];

const entry = (id, accountId, kind, cents, note, owner) => ({ id, account: accountId, kind, cents, note, owner });
/** The journal after EXCHANGE, newest first: a refused debit and transfer are journalled, the other refusals are not. */
const ACTIVITY = [
  entry(13, 3, "refused", 1, "one more", "Priya Sharma"),
  entry(12, 4, "credit", 360000, "everything", BO),
  entry(11, 3, "debit", 360000, "everything", "Priya Sharma"),
  entry(10, 4, "refused", 1, "one more", BO),
  entry(9, 4, "debit", 1, "all of it", BO),
  entry(8, 4, "credit", 1, "first cent", BO),
  entry(7, 2, "refused", 999900, "vintage synthesizer", "Marcus Webb"),
  entry(6, 1, "credit", 6240, "dinner split", "Amelia Chen"),
  entry(5, 2, "debit", 6240, "dinner split", "Marcus Webb"),
  entry(4, 1, "debit", 185000, "rent — 12 Fern St", "Amelia Chen"),
  entry(3, 3, "credit", 360000, "research grant Q1", "Priya Sharma"),
  entry(2, 2, "credit", 198025, "freelance invoice #4021", "Marcus Webb"),
  entry(1, 1, "credit", 425000, "March salary — Nimble Robotics", "Amelia Chen"),
];

const send = (port, method, target, body) => call(port, method, target, body === null ? "" : JSON.stringify(body), "application/json");

async function exchange(memory, port) {
  for (const [method, target, body, status, answer] of EXCHANGE) {
    const reply = await send(port, method, target, body);
    const label = `[${memory}] ${method} ${target} ${JSON.stringify(body)}`;
    assert.equal(reply.status, status, label);
    assert.deepEqual(JSON.parse(reply.body), answer, label);
    assert.equal(reply.headers["content-type"], "application/json", label);
    assert.equal(reply.headers["access-control-allow-origin"], "*", label);
  }
  const garbled = await call(port, "POST", "/api/deposit", "not json", "application/json");
  assert.deepEqual([garbled.status, garbled.body], [422, '{"error":"amount must be positive"}'], `[${memory}] a body that is not JSON`);
  const preflight = await send(port, "OPTIONS", "/api/deposit", null);
  assert.deepEqual([preflight.status, preflight.body, preflight.headers["access-control-allow-origin"],
    preflight.headers["access-control-allow-methods"], preflight.headers["access-control-allow-headers"], preflight.headers["access-control-max-age"]],
  [204, "", "*", "GET, POST", "Content-Type", "600"], `[${memory}] preflight`);
  return EXCHANGE.length + 2;
}

/** The journal as it stands, then with enough new rows to pass the cap: only the newest 50 come back. */
async function activity(memory, port) {
  const before = await send(port, "GET", "/api/activity", null);
  assert.deepEqual([before.status, JSON.parse(before.body)], [200, ACTIVITY], `[${memory}] activity`);
  for (let cent = 1; cent <= EXTRA_DEPOSITS; cent += 1) {
    assert.equal((await send(port, "POST", "/api/deposit", { account: 2, cents: cent, note: `drip ${cent}` })).status, 200, `[${memory}] drip ${cent}`);
  }
  const rows = JSON.parse((await send(port, "GET", "/api/activity", null)).body);
  const newest = ACTIVITY.length + EXTRA_DEPOSITS;
  assert.deepEqual(rows.map((row) => row.id), Array.from({ length: ACTIVITY_CAP }, (_, at) => newest - at), `[${memory}] capped activity ids`);
  assert.deepEqual(rows[0], entry(newest, 2, "credit", EXTRA_DEPOSITS, `drip ${EXTRA_DEPOSITS}`, "Marcus Webb"), `[${memory}] newest row`);
  return EXTRA_DEPOSITS + 2;
}

async function runMemory(memory) {
  const bin = process.env[`TALON_BIN_${memory.toUpperCase()}`];
  assert.ok(bin && existsSync(bin), `set TALON_BIN_${memory.toUpperCase()} to the compiled server`);
  const dir = mkdtempSync(path.join(tmpdir(), "talon-"));
  const hold = path.join(dir, "hold");
  const port = await freePort();
  writeFileSync(hold, "");
  const server = spawn(bin, [], {
    env: { ...process.env, TALON_HOLD: hold, TALON_API_PORT: String(port), TALON_DB: path.join(dir, "bank.db") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let printed = "";
  server.stdout.on("data", (chunk) => { printed += chunk; });
  try {
    await listening("talon server", server, async () => printed.includes("└────"));
    const requests = (await exchange(memory, port)) + (await activity(memory, port));
    const ended = once(server, "exit");
    rmSync(hold);
    assert.deepEqual(await ended, [0, null], `[${memory}] exit`);
    assert.equal(printed.trimEnd().split("\n").at(-1), `[metrics] ${TOUR_REQUESTS + requests} requests served — goodbye`, `[${memory}] hit count`);
    console.log(`ok talon [${memory}]: ${requests} requests checked`);
  } finally {
    server.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const memory of ["gc", "arc"]) await runMemory(memory);
