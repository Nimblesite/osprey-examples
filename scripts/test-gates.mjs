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

function runPhases(workflowPath) {
  const result = spawnSync(osprey, [path.join(here, "ci-phases.py"), "--run", "--quiet", "--no-warnings"], {
    cwd: root,
    env: { ...process.env, CI_WORKFLOW: workflowPath },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test("ci-phases.py accepts the repository CI workflow [CI-PHASES]", () => {
  const output = runPhases(path.join(root, ".github/workflows/ci.yml"));
  assert.match(output, / 0 failed$/, output);
});

test("ci-phases.py rejects missing phases, over-budget test timeouts and missing coverage [CI-PHASES]", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ci-phases-"));
  try {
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
    assert.match(output, /phase 1 must have the jobs build and lint/);
    assert.match(output, /phase 3: there is no coverage job/);
    assert.match(output, /timeout-minutes 30 is over the 15-minute test budget/);
    assert.match(output, /ci: does not require test/);
    assert.doesNotMatch(output, / 0 failed$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("coverage.mjs passes above threshold and fails below threshold or on missing reports [EXAMPLES-COVERAGE]", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cov-gate-"));
  try {
    const thresholds = path.join(dir, "thresholds.json");
    writeFileSync(thresholds, JSON.stringify({
      default_threshold: 90,
      projects: { "src/osprey/examples/demo": 95 },
    }));
    const good = path.join(dir, "good.json");
    writeFileSync(good, JSON.stringify({
      files: {
        [path.join(root, "src/osprey/examples/demo/app.osp")]: { lines: { "1": 1, "2": 1, "3": 1, "4": 1, "5": 1 } },
        [path.join(root, "src/osprey/packages/json/src/doc.ospml")]: { lines: { "1": 0 } },
      },
    }));
    const pass = spawnSync("node", [path.join(here, "coverage.mjs"), "--thresholds", thresholds, root, good], { encoding: "utf8" });
    assert.equal(pass.status, 0, pass.stderr);
    assert.match(pass.stdout, /ok   src\/osprey\/examples\/demo: 1 files, 5\/5 lines, 100%/);

    const low = path.join(dir, "low.json");
    writeFileSync(low, JSON.stringify({
      files: {
        [path.join(root, "src/osprey/examples/demo/app.osp")]: { lines: { "1": 1, "2": 0, "3": 0, "4": 0, "5": 0 } },
      },
    }));
    const failLow = spawnSync("node", [path.join(here, "coverage.mjs"), "--thresholds", thresholds, root, low], { encoding: "utf8" });
    assert.notEqual(failLow.status, 0);
    assert.match(failLow.stderr, /coverage 20% is below 95%/);

    const stray = path.join(dir, "stray.json");
    writeFileSync(stray, JSON.stringify({
      files: {
        [path.join(root, "src/osprey/examples/unlisted/a.osp")]: { lines: { "1": 1 } },
      },
    }));
    const failStray = spawnSync("node", [path.join(here, "coverage.mjs"), "--thresholds", thresholds, root, good, stray], { encoding: "utf8" });
    assert.notEqual(failStray.status, 0);
    assert.match(failStray.stderr, /in no project/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
