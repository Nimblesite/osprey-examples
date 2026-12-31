// Live loopback HTTP E2E check for statefulhttp/server.osp under GC and ARC [EXAMPLES-SUITE]:
// starts each compiled server, drives a table of GET/POST requests and asserts every status,
// body, counter and persisted /tmp/osprey_tasks.db snapshot, then everything the server says:
// its banner and the access-log line of every request, on stdout and in /tmp/osprey_server.log
// (served counter, task id, gauge capped at 28 blocks, bytes written or -1 when the write
// fails), and what a second server prints and exits with while the port is taken.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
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

const GAUGE_CAP = 28;
/** Every task of the session: 29, one past the gauge's 28 blocks, the third in bytes that are not ASCII. */
const BODIES = ["Ship three-phase CI", "Verify ARC memory safety", "café ☕", ...Array.from({ length: GAUGE_CAP - 2 }, (_, at) => `drip ${at + 4}`)];
const FILLED = BODIES.map((body, at) => `#${at + 1} ${body}\n`).join("");
const FILL = [
  ...BODIES.slice(2).map((body, at) => ["POST", "/tasks", body, 201, `created task #${at + 3}\n`]),
  ["GET", "/stats", "", 200, "requests=34 tasks=29\n"],
];
/**
 * With a folder in the snapshot's place the write fails: the task is still stored and served, and the log
 * says -1 bytes. Any other method reads like a GET and is logged under its own name.
 */
const UNSAVED = [
  ["POST", "/tasks", "unsaved", 201, "created task #30\n", -1],
  ["GET", "/", "", 200, `${FILLED}#30 unsaved\n`],
  ["GET", "/stats", "", 200, "requests=37 tasks=30\n"],
  ["DELETE", "/stats", "", 200, "requests=38 tasks=30\n"],
];
const SESSION = [["GET", "/", "", 200, ""], ...EXCHANGE, ...FILL, ...UNSAVED];

const esc = (code, text) => `\x1b[${code}m${text}\x1b[0m`;
const c256 = (colour, text) => esc(`38;5;${colour}`, text);
const dim = (text) => esc("2", text);
const BADGE = { GET: "\x1b[1;30;48;5;117m GET  \x1b[0m", POST: "\x1b[1;30;48;5;213m POST \x1b[0m", DELETE: "\x1b[1;30;48;5;250m DELETE \x1b[0m" };
const DIVIDER = c256("239", `  ${"─".repeat(54)}`);
/** The startup banner, line by line. */
const BANNER = [
  "",
  c256("51", "   ██████╗ ███████╗██████╗ ██████╗ ███████╗██╗   ██╗"),
  c256("45", "  ██╔═══██╗██╔════╝██╔══██╗██╔══██╗██╔════╝╚██╗ ██╔╝"),
  c256("39", "  ██║   ██║███████╗██████╔╝██████╔╝█████╗   ╚████╔╝ "),
  c256("99", "  ██║   ██║╚════██║██╔═══╝ ██╔══██╗██╔══╝    ╚██╔╝  "),
  c256("135", "  ╚██████╔╝███████║██║     ██║  ██║███████╗   ██║   "),
  c256("171", "   ╚═════╝ ╚══════╝╚═╝     ╚═╝  ╚═╝╚══════╝   ╚═╝   "),
  "",
  `  ${c256("46", "●")}${dim(" live  ")}${esc("1", c256("159", `http://127.0.0.1:${PORT}`))}${dim("   ·   state lives in algebraic-effect handlers")}`,
  DIVIDER,
  `  ${BADGE.GET}  ${dim("/")}         list tasks`,
  `  ${BADGE.GET}  ${dim("/stats")}    server metrics`,
  `  ${BADGE.POST} ${dim("/tasks")}    add a task ${dim("(body = task text)")}`,
  DIVIDER,
];

/** The access-log line of each SESSION request, from a model of the served counter, the task table and its snapshot's size. */
function expectedLog() {
  let tasks = "";
  let id = 0;
  return SESSION.map(([method, route, payload, , , written], at) => {
    if (method !== "POST") return `${BADGE[method]} ${dim(route)}${dim(`  ·  ${at + 1} served`)}`;
    id += 1;
    tasks += `#${id} ${payload}\n`;
    const gauge = c256("213", "▰".repeat(Math.min(id, GAUGE_CAP)));
    return `${BADGE.POST}  ${esc("92", "✚")} ${esc("1", esc("93", `"${payload}"`))}  ${esc("36", `#${id}`)}  ${gauge}${dim(`  ${written ?? Buffer.byteLength(tasks)}B`)}`;
  });
}

const call = (method, target, body = "") => journeyCall(PORT, method, target, body).then(({ status, body: text }) => ({ status, body: text }));

/** Everything `stream` has written so far, as text. */
function capture(stream) {
  let text = "";
  stream.setEncoding("utf8").on("data", (chunk) => { text += chunk; });
  return () => text;
}

/** The server prints its whole banner once it listens; the one request sent after that is the session's first. */
const waitListening = (server, printed) => listening("statefulhttp server", server, async () => {
  if (printed().split("\n").length <= BANNER.length) return null;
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

const clean = () => [DB, LOG].forEach((file) => rmSync(file, { force: true, recursive: true }));

async function exchange(memory, rows) {
  for (const [method, route, payload, status, body] of rows) {
    assert.deepEqual(await call(method, route, payload), { status, body }, `[${memory}] ${method} ${route}`);
  }
}

/** The compiled server at the repository root, with what it has said so far. */
function launched(bin, stderr) {
  const server = spawn(bin, [], { cwd: root, stdio: ["ignore", "pipe", stderr] });
  return { server, printed: capture(server.stdout) };
}

/** A second server while the first holds the port says why on one line and exits 1. */
async function refused(memory, bin) {
  const { server: second, printed: said } = launched(bin, "ignore");
  try {
    const ended = await once(second, "close", { signal: AbortSignal.timeout(10_000) });
    assert.deepEqual(ended, [1, null], `[${memory}] exit of a second server on port ${PORT}`);
    assert.match(said(), new RegExp(`^cannot listen on 127\\.0\\.0\\.1:${PORT}: \\S[^\\n]*\\n$`), `[${memory}] a second server on port ${PORT}`);
  } finally {
    second.kill("SIGKILL");
  }
}

async function journey(memory, bin, server, printed) {
  const initial = await waitListening(server, printed);
  assert.deepEqual(initial, { status: 200, body: "" }, `[${memory}] initial GET /`);
  await exchange(memory, EXCHANGE);
  assert.equal(readFileSync(DB, "utf8"), EXPECTED_TASKS, `[${memory}] persisted snapshot`);
  await exchange(memory, FILL);
  assert.equal(readFileSync(DB, "utf8"), FILLED, `[${memory}] persisted snapshot of ${BODIES.length} tasks`);
  await refused(memory, bin);
  rmSync(DB);
  mkdirSync(DB);
  await exchange(memory, UNSAVED);
  assert.equal(readFileSync(LOG, "utf8"), expectedLog().map((line) => `${line}\n`).join(""), `[${memory}] ${LOG}`);
  assert.equal(server.exitCode, null, `[${memory}] the server is still running`);
}

async function runMemory(memory) {
  clean();
  const bin = binaryFor(memory);
  const { server, printed } = launched(bin, "pipe");
  const closed = once(server, "close");
  try {
    await journey(memory, bin, server, printed);
  } finally {
    await stop(server);
    clean();
  }
  await closed;
  assert.deepEqual(printed().split("\n"), [...BANNER, ...expectedLog().map((line) => `  ${line}`), ""], `[${memory}] everything the server printed`);
  console.log(`ok statefulhttp [${memory}]: ${SESSION.length} requests, ${BANNER.length + SESSION.length} printed lines, 2 snapshots, the log file and a refused second server checked`);
}

for (const memory of ["gc", "arc"]) await runMemory(memory);
