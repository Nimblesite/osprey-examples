// One loopback HTTP request and the wait for a spawned server to answer, shared by the live
// server journeys (test-statefulhttp.mjs, test-talon.mjs, test-cleanarch.mjs) [EXAMPLES-SUITE]. Run on its own it
// prints a free loopback port, which scripts/test.sh hands the CMS start check.
import assert from "node:assert/strict";
import { existsSync, realpathSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { fileURLToPath } from "node:url";

/** `method target` on 127.0.0.1:`port`: answers `{ status, body, headers }`. */
export function call(port, method, target, body = "", contentType = "text/plain; charset=utf-8") {
  const payload = Buffer.from(body);
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1", port, method, path: target, agent: false,
      headers: { "Content-Type": contentType, "Content-Length": payload.length },
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString("utf8"), headers: res.headers }));
    });
    req.setTimeout(10_000, () => req.destroy(new Error(`${method} ${target} timed out`)));
    req.on("error", reject);
    req.end(payload);
  });
}

/** The server scripts/test.sh compiled for `memory`, named in `<prefix>_BIN_<MEMORY>`. */
export function compiledServer(prefix, memory) {
  const name = `${prefix}_BIN_${memory.toUpperCase()}`;
  const bin = process.env[name];
  assert.ok(bin && existsSync(bin), `set ${name} to the compiled server`);
  return bin;
}

/** The first reply `probe` accepts, retried until `server` answers or 10 seconds pass. */
export async function listening(name, server, probe) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(`${name} exited early (${server.exitCode ?? server.signalCode})`);
    }
    try {
      const reply = await probe();
      if (reply) return reply;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`${name} did not answer within 10 seconds`);
}

/** A loopback port nothing is listening on, chosen by the system, so two runs on one machine cannot collide. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(await freePort());
