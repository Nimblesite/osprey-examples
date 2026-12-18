// Contract tests for the repository's CI gates [CI-PHASES] [EXAMPLES-COVERAGE]:
// proves ci-phases.py rejects invalid phase graphs and accepts .github/workflows/ci.yml,
// and coverage.mjs rejects missing reports, unmapped files and below-threshold coverage.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const osprey = process.env.OSPREY || execFileSync(path.join(here, "osprey-compiler.sh"), { encoding: "utf8" }).trim();

function withTempDir(prefix, fn) {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runPhases(workflowPath) {
  const result = spawnSync(osprey, [path.join(here, "ci-phases.py"), "--run", "--quiet", "--no-warnings"], {
    cwd: root,
    env: { ...process.env, CI_WORKFLOW: workflowPath },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function writeReport(dir, name, entries) {
  const report = path.join(dir, name);
  const files = Object.fromEntries(entries.map(([rel, lines]) => [path.join(root, rel), { lines }]));
  writeFileSync(report, JSON.stringify({ files }));
  return report;
}

function runCoverage(thresholds, reports) {
  return spawnSync("node", [path.join(here, "coverage.mjs"), "--thresholds", thresholds, root, ...reports], { encoding: "utf8" });
}

test("ci-phases.py accepts the repository CI workflow [CI-PHASES]", () => {
  assert.match(runPhases(path.join(root, ".github/workflows/ci.yml")), / 0 failed$/);
});

test("ci-phases.py rejects missing phases, over-budget test timeouts and missing coverage [CI-PHASES]", () => {
  withTempDir("ci-phases-", (dir) => {
    const broken = path.join(dir, "broken.yml");
    writeFileSync(broken, [
      "name: Broken",
      "jobs:",
      "  lint:",
      "    timeout-minutes: 10",
      "  test:",
      "    needs: lint",
      "    timeout-minutes: 30",
      "  ci:",
      "    needs: [lint]",
      "",
    ].join("\n"));
    const output = runPhases(broken);
    for (const expected of [
      /phase 1 must have the jobs build and lint/,
      /phase 3: there is no coverage job/,
      /timeout-minutes 30 is over the 15-minute test budget/,
      /ci: does not require test/,
    ]) assert.match(output, expected);
    assert.doesNotMatch(output, / 0 failed$/);
  });
});

test("coverage.mjs passes above threshold and fails below threshold or on unmapped files [EXAMPLES-COVERAGE]", () => {
  withTempDir("cov-gate-", (dir) => {
    const thresholds = path.join(dir, "thresholds.json");
    writeFileSync(thresholds, JSON.stringify({ default_threshold: 90, projects: { "src/osprey/examples/demo": 95 } }));
    const good = writeReport(dir, "good.json", [
      ["src/osprey/examples/demo/app.osp", { "1": 1, "2": 1, "3": 1, "4": 1, "5": 1 }],
      ["src/osprey/packages/json/src/doc.ospml", { "1": 0 }],
    ]);
    const low = writeReport(dir, "low.json", [["src/osprey/examples/demo/app.osp", { "1": 1, "2": 0, "3": 0, "4": 0, "5": 0 }]]);
    const stray = writeReport(dir, "stray.json", [["src/osprey/examples/unlisted/a.osp", { "1": 1 }]]);

    const pass = runCoverage(thresholds, [good]);
    assert.equal(pass.status, 0, pass.stderr);
    assert.match(pass.stdout, /ok   src\/osprey\/examples\/demo: 1 files, 5\/5 lines, 100%/);

    const failLow = runCoverage(thresholds, [low]);
    assert.notEqual(failLow.status, 0);
    assert.match(failLow.stderr, /coverage 20% is below 95%/);

    const failStray = runCoverage(thresholds, [good, stray]);
    assert.notEqual(failStray.status, 0);
    assert.match(failStray.stderr, /in no project/);
  });
});
