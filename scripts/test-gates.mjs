// Contract tests for the repository's CI gates [CI-PHASES] [EXAMPLES-COVERAGE] [COVERAGE-RATCHET]:
// validates config JSON, proves ci-phases.py rejects invalid phase graphs / cache-write slop / missing
// ratchet and accepts .github/workflows/ci.yml, proves coverage.mjs enforces thresholds and ratchets, and proves
// test.sh rejects a suite that stops partway.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  const result = spawnSync(osprey, [path.join(here, "ci-phases.py"), "--run", "--quiet", "--warnings-as-errors"], {
    cwd: root,
    env: { ...process.env, CI_WORKFLOW: workflowPath },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function writeJson(dir, name, data) {
  const file = path.join(dir, name);
  writeFileSync(file, JSON.stringify(data));
  return file;
}

function writeReport(dir, name, entries) {
  const files = Object.fromEntries(entries.map(([rel, lines]) => [path.join(root, rel), { lines }]));
  return writeJson(dir, name, { files });
}

function runCoverage(thresholds, reports, baseline = null) {
  const args = [path.join(here, "coverage.mjs"), "--thresholds", thresholds];
  if (baseline) args.push("--baseline", baseline);
  return spawnSync("node", [...args, root, ...reports], { encoding: "utf8" });
}

test("repository configuration JSON files parse cleanly", () => {
  for (const rel of [".vscode/settings.json", ".github/repository-settings.json", "coverage-thresholds.json", ".devcontainer/devcontainer.json", ".agents/environment.json"]) {
    assert.equal(typeof JSON.parse(readFileSync(path.join(root, rel), "utf8")), "object", rel);
  }
});

test("ci-phases.py accepts the repository CI workflow [CI-PHASES]", () => {
  assert.match(runPhases(path.join(root, ".github/workflows/ci.yml")), / 0 failed$/);
});

test("ci-phases.py rejects missing phases, over-budget timeouts, phase 2 cache writes and missing ratchet [CI-PHASES]", () => {
  withTempDir("ci-phases-", (dir) => {
    const broken = path.join(dir, "broken.yml");
    writeFileSync(broken, [
      "name: Broken",
      "jobs:",
      "  lint:",
      "    timeout-minutes: 25",
      "  test:",
      "    needs: lint",
      "    timeout-minutes: 30",
      "    steps:",
      "      - name: short step must not mask job timeout",
      "        timeout-minutes: 5",
      "      - uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9",
      "      - with:",
      "          name: coverage-suites",
      "  coverage:",
      "    needs: [test]",
      "    timeout-minutes: 5",
      "    steps:",
      "      - run: |",
      "          # --baseline in a comment must not satisfy the ratchet",
      "          node scripts/coverage.mjs . target/coverage/*.json",
      "  ci:",
      "    needs: [lint]",
      "",
    ].join("\n"));
    const output = runPhases(broken);
    for (const expected of [
      /phase 1 must have the jobs build and lint/,
      /lint: timeout-minutes 25 is over the 15-minute phase 1 budget/,
      /timeout-minutes 30 is over the 15-minute test budget/,
      /phase 2 test jobs must use actions\/cache\/restore/,
      /coverage: must pass --baseline to enforce \[COVERAGE-RATCHET\]/,
      /ci: does not require test, coverage/,
    ]) assert.match(output, expected);
    assert.doesNotMatch(output, / 0 failed$/);
  });
});

test("coverage.mjs enforces thresholds, rejects unmapped files and enforces monotonic ratchet [COVERAGE-RATCHET]", () => {
  withTempDir("cov-gate-", (dir) => {
    const thresholds = writeJson(dir, "thresholds.json", { default_threshold: 90, projects: { "src/osprey/examples/demo": 95 } });
    const emptyProjects = writeJson(dir, "empty.json", { default_threshold: 90, projects: {} });
    const higherBase = writeJson(dir, "higher-base.json", { default_threshold: 90, projects: { "src/osprey/examples/demo": 96 } });
    const removedBase = writeJson(dir, "removed-base.json", {
      default_threshold: 90,
      projects: { "src/osprey/examples/demo": 95, "src/osprey/examples/gone": 90 },
    });
    const lowerBase = writeJson(dir, "lower-base.json", { default_threshold: 90, projects: { "src/osprey/examples/demo": 94 } });
    const good = writeReport(dir, "good.json", [
      ["src/osprey/examples/demo/app.osp", { "1": 1, "2": 1, "3": 1, "4": 1, "5": 1 }],
      ["src/osprey/packages/json/src/doc.ospml", { "1": 0 }],
    ]);
    const low = writeReport(dir, "low.json", [["src/osprey/examples/demo/app.osp", { "1": 1, "2": 0, "3": 0, "4": 0, "5": 0 }]]);
    const stray = writeReport(dir, "stray.json", [["src/osprey/examples/unlisted/a.osp", { "1": 1 }]]);

    const pass = runCoverage(thresholds, [good], lowerBase);
    assert.equal(pass.status, 0, pass.stderr);
    assert.match(pass.stdout, /ok   src\/osprey\/examples\/demo: 1 files, 5\/5 lines, 100%/);

    const formalDrop = writeJson(dir, "formal-drop.json", {
      default_threshold: 90,
      projects: { "src/osprey/examples/demo": 95 },
      formal_verification: { proofs: 4, mutants_rejected: 5, oracle_rows: 68 },
    });
    const formalBase = writeJson(dir, "formal-base.json", {
      default_threshold: 90,
      projects: { "src/osprey/examples/demo": 95 },
      formal_verification: { proofs: 5, mutants_rejected: 5, oracle_rows: 68 },
    });
    for (const [args, expected] of [
      [[thresholds, [low], null], /coverage 20% is below 95%/],
      [[thresholds, [good, stray], null], /in no project/],
      [[thresholds, [good], higherBase], /threshold 95% is below baseline 96%/],
      [[thresholds, [good], removedBase], /threshold 90% was removed/],
      [[thresholds, [good], path.join(dir, "missing-baseline.json")], /baseline file not found/],
      [[emptyProjects, [good], null], /defines no projects/],
      [[formalDrop, [good], formalBase], /formal_verification\.proofs 4 is below baseline 5/],
    ]) {
      const result = runCoverage(...args);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
    }
  });
});

test("verify-proofs.sh rejects sorry, native_decide, unaudited theorems, custom axioms, passing mutants and floor drops [EXAMPLES-PROOFS]", () => {
  withTempDir("proof-gate-", (dir) => {
    const stub = path.join(dir, "fake-lean.sh");
    writeFileSync(stub, [
      "#!/bin/sh",
      'grep -q "FAIL_LEAN" "$1" && exit 1',
      'grep -q "CUSTOM_AX" "$1" && { echo "\'ok\' depends on axioms: [EvilAxiom]"; exit 0; }',
      'grep -q "NO_PRINT" "$1" && exit 0',
      'echo "\'ok\' does not depend on any axioms"',
      "exit 0",
      "",
    ].join("\n"));
    chmodSync(stub, 0o755);
    const runProofs = (sub, cwd = root) =>
      spawnSync("bash", [path.join(here, "verify-proofs.sh"), sub], {
        cwd,
        env: { ...process.env, LEAN_BIN: stub },
        encoding: "utf8",
      });

    for (const [name, proofSrc, mutantSrc, expected] of [
      ["sorry", "theorem bad : 1 = 2 := by sorry\n", "FAIL_LEAN\n", /forbidden sorry\/admit\/axiom\/native_decide/],
      ["native-decide", "theorem ok : 1 = 1 := by native_decide\n", "FAIL_LEAN\n", /forbidden sorry\/admit\/axiom\/native_decide/],
      ["no-theorem", "def ok := 1\n", "FAIL_LEAN\n", /declares no theorem or lemma/],
      ["partial-audit", "theorem ok : 1 = 1 := rfl\ntheorem sneaky : 2 = 2 := rfl\n", "FAIL_LEAN\n", /missing #print axioms audit for: sneaky/],
      ["custom-ax", "theorem ok : 1 = 1 := rfl\n-- CUSTOM_AX\n", "FAIL_LEAN\n", /unexpected axiom/],
      ["no-audit", "theorem ok : 1 = 1 := rfl\n-- NO_PRINT\n", "FAIL_LEAN\n", /missing #print axioms audit for: ok/],
      ["mutant-pass", "theorem ok : 1 = 1 := rfl\n", "theorem trivial : 1 = 1 := rfl\n", /planted bug unexpectedly passed Lean/],
    ]) {
      const sub = path.join(dir, name);
      mkdirSync(path.join(sub, "mutants"), { recursive: true });
      writeFileSync(path.join(sub, "Case.lean"), proofSrc);
      writeFileSync(path.join(sub, "mutants/Mutant.lean"), mutantSrc);
      const res = runProofs(sub);
      assert.notEqual(res.status, 0, name);
      assert.match(res.stdout, expected, name);
    }

    for (const [name, cfg, expected] of [
      ["floor-drop", { formal_verification: { proofs: 5, mutants_rejected: 1, oracle_rows: 1 } }, /formal_verification\.proofs 1 < floor 5/],
      ["missing-formal", { default_threshold: 90, projects: {} }, /missing formal_verification floors/],
    ]) {
      const box = path.join(dir, name);
      mkdirSync(path.join(box, "proofs/mutants"), { recursive: true });
      writeFileSync(path.join(box, "proofs/Case.lean"), "theorem ok : 1 = 1 := rfl\n");
      writeFileSync(path.join(box, "proofs/mutants/Mutant.lean"), "FAIL_LEAN\n");
      writeJson(box, "coverage-thresholds.json", cfg);
      const res = runProofs("proofs", box);
      assert.notEqual(res.status, 0, name);
      assert.match(res.stderr, expected, name);
    }
  });
});

/** Run one function of .devcontainer/setup.sh under `set -euo pipefail` with `stubs` defined over its
 * helpers and each path in `moved` replaced, so an installed tool is neither found nor touched. */
function runSetup(name, stubs, call = name, moved = {}) {
  const script = readFileSync(path.join(root, ".devcontainer/setup.sh"), "utf8");
  const source = Object.entries(moved).reduce((text, [from, to]) => text.replaceAll(from, to), script);
  const body = source.match(new RegExp(`^${name}\\(\\) [{(]\\n[\\s\\S]*?^[})]$`, "m"));
  assert.ok(body, `${name} is in setup.sh`);
  return spawnSync("bash", ["-c", `set -euo pipefail\n${body[0]}\n${stubs}\n${call}`], { encoding: "utf8" });
}

test("cloud setup installs no download whose pinned SHA-256 differs", { skip: process.platform !== "linux" }, () => {
  withTempDir("setup-pins-", (dir) => {
    // Every download answers with a script (and a checksum list that vouches for it) that would leave a mark.
    const stubs = `command() { [ "$1" != -v ] && builtin command "$@"; }
      node() { echo v0; }; as_root() { touch "${dir}/ran"; }; session_path() { :; }; session_env() { :; }
      export HOME="${dir}" CARGO_HOME="${dir}/cargo"
      fetch() { printf '#!/bin/sh\\ntouch "${dir}/ran"\\n' > "$2"
        case "$3" in *SHASUMS256.txt) echo "$(printf '#!/bin/sh\\ntouch "${dir}/ran"\\n' | sha256sum | cut -d' ' -f1)  node-v24.0.0-linux-x64.tar.xz" > "$2" ;; esac; }`;
    for (const name of ["node_24", "uv_tool", "rust"]) {
      const result = runSetup(name, stubs, name, { "/opt/node24": `${dir}/node24` });
      assert.notEqual(result.status, 0, name);
      assert.match(result.stdout + result.stderr, /FAILED/, name);
      assert.equal(existsSync(path.join(dir, "ran")), false, `${name} used an unverified download`);
    }
  });
});

test("cloud setup puts /etc/hosts back after success, failure and being stopped", { skip: process.platform !== "linux" }, () => {
  withTempDir("setup-hosts-", (dir) => {
    const hosts = path.join(dir, "hosts");
    const ready = path.join(dir, "ready");
    const original = "127.0.0.1 localhost\n";
    const stubs = `export HTTPS_PROXY=http://proxy:1; curl() { return 1; }; apt_packages() { :; }; sleep() { :; }
      cat() { command cat "${hosts}"; }
      as_root() { case "$1" in tee) command tee "${hosts}" ;; esac; }
      pointed() { grep -q packages-api.ospreylang.dev "${hosts}" || exit 9; }`;
    for (const [label, call, status] of [
      ["success", "work() { pointed; }; with_registry work", 0],
      ["failure", "work() { pointed; exit 3; }; with_registry work", 3],
      [
        "external SIGTERM during child",
        `work() { pointed; touch "${ready}"; exec /bin/sleep 30; }; with_registry work & p=$!; until [ -f "${ready}" ]; do /bin/sleep 0.05; done; kill -TERM "$p"; wait "$p"`,
        143,
      ],
      [
        "external SIGINT during child",
        `work() { pointed; touch "${ready}"; exec /bin/sleep 30; }; (until [ -f "${ready}" ]; do /bin/sleep 0.05; done; kill -INT $$) & with_registry work`,
        130,
      ],
    ]) {
      writeFileSync(hosts, original);
      rmSync(ready, { force: true });
      const result = runSetup("with_registry", stubs, call);
      assert.equal(result.status, status, `${label}: ${result.stderr}`);
      assert.equal(readFileSync(hosts, "utf8"), original, label);
    }
  });
});

test("graphics scenes build whether Osprey compiles and links in one step or two [EXAMPLES-GRAPHICS-HEADLESS]", () => {
  withTempDir("graphics-cc-", (dir) => {
    for (const cache of ["", path.join(dir, "cache")]) {
      const env = { ...process.env, FAIL_FAST: "0", OSPREY_COVERAGE_DIR: "" };
      delete env.OSPREY_TEST_CACHE_DIR;
      const result = spawnSync(path.join(here, "test.sh"), ["--build", osprey, "graphics"], {
        env: cache ? { ...env, OSPREY_TEST_CACHE_DIR: cache } : env,
        encoding: "utf8",
      });
      assert.equal(result.status, 0, `cache "${cache}": ${result.stdout}`);
      assert.match(result.stdout, /^6 checks, 0 failed$/m);
    }
  });
});

test("test.sh fails a suite or doctest run that stops partway with exit 0 [EXAMPLES-SUITE]", () => {
  withTempDir("suite-count-", (dir) => {
    const fake = path.join(dir, "osprey");
    const run = (example, summary) => {
      writeFileSync(fake, `#!/bin/sh\ncat <<'END'\n${summary}\nEND\n`);
      chmodSync(fake, 0o755);
      return spawnSync(path.join(here, "test.sh"), [fake, example], {
        env: { ...process.env, OSPREY_TEST_CACHE_DIR: path.join(dir, "cache"), OSPREY_COVERAGE_DIR: "", FAIL_FAST: "0" },
        encoding: "utf8",
      });
    };
    const suite = (ran, passed = ran, skipped = 0) => `# tests=${ran} passed=${passed} failed=0 skipped=${skipped}`;
    const complete = run("tui", suite(4));
    assert.equal(complete.status, 0, complete.stdout);
    assert.match(complete.stdout, /6 checks, 0 failed/);
    for (const summary of [suite(3), suite(5), suite(4, 3), suite(4, 3, 1), suite(0), suite(40), "ok 1 - died here"]) {
      const partial = run("tui", summary);
      assert.equal(partial.status, 1, summary);
      assert.match(partial.stdout, /expected 4 passing tests/, summary);
      assert.match(partial.stdout, /6 checks, 2 failed/, summary);
    }
    const doctests = (n) => run("cleanarch_todo", `${suite(107)}\ndoctests: ${n} passed, 0 failed`);
    assert.equal(doctests(22).status, 0);
    assert.match(doctests(21).stdout, /expected 22 passing doctests[\s\S]*7 checks, 1 failed/);
    // Talon's run also counts the examples of @osprey/prop, whose own count is taken off.
    const talon = (total) => run("talon", `${suite(18)}\nEND\ncase "$1" in */prop) n=66 ;; *) n=${total} ;; esac\ncat <<END\ndoctests: $n passed, 0 failed`);
    assert.doesNotMatch(talon(73).stdout, /FAIL talon backend doctests/);
    assert.match(talon(72).stdout, /expected 7 passing doctests, got 6 \(72 run, 66 of them in \S+packages\/prop\)/);
  });
});

test("make setup works outside a git repository (release source tarball)", () => {
  withTempDir("tarball-setup-", (dir) => {
    copyFileSync(path.join(root, "Makefile"), path.join(dir, "Makefile"));
    mkdirSync(path.join(dir, "scripts"), { recursive: true });
    const stub = path.join(dir, "scripts/osprey-packages.sh");
    writeFileSync(stub, "#!/bin/sh\nexit 0\n");
    chmodSync(stub, 0o755);
    const result = spawnSync("make", ["-C", dir, "setup", `OSPREY=${osprey}`], { encoding: "utf8" });
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  });
});

test("dev container shares the Osprey CI image and installs nothing after start [CI-LINUX-SHARED-IMAGE]", () => {
  const raw = readFileSync(path.join(root, ".devcontainer/devcontainer.json"), "utf8");
  const cfg = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, ""));
  assert.equal(cfg.image, "ghcr.io/nimblesite/osprey-devcontainer:amd64");
  assert.ok(cfg.runArgs?.includes("--platform=linux/amd64"));
  for (const hook of ["onCreateCommand", "updateContentCommand", "postCreateCommand", "postStartCommand", "postAttachCommand"]) {
    assert.equal(cfg[hook], undefined, hook);
  }
  assert.deepEqual(Object.keys(cfg.features ?? {}), ["ghcr.io/anthropics/devcontainer-features/claude-code:1.0"]);
  const lock = JSON.parse(readFileSync(path.join(root, ".devcontainer/devcontainer-lock.json"), "utf8"));
  assert.match(lock.features["ghcr.io/anthropics/devcontainer-features/claude-code:1.0"]?.integrity ?? "", /^sha256:/);
  assert.ok(cfg.mounts?.some((m) => m.includes("target=/workspace/target,type=volume")));
  assert.equal(cfg.containerEnv?.CLAUDE_CONFIG_DIR, "/home/vscode/.claude");
  assert.ok(cfg.mounts?.some((m) => m.includes("target=/home/vscode/.claude,type=volume")));
  const agyEnv = JSON.parse(readFileSync(path.join(root, ".agents/environment.json"), "utf8"));
  assert.equal(agyEnv.install, "bash .devcontainer/setup.sh");
});
