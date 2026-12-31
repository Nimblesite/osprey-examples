// Contract tests for the repository's CI gates [CI-PHASES] [EXAMPLES-COVERAGE] [COVERAGE-RATCHET]:
// validates config JSON, proves ci-phases.py rejects invalid phase graphs / cache-write slop / missing
// ratchet and accepts .github/workflows/ci.yml, proves coverage.mjs enforces thresholds and ratchets, and proves
// test.sh rejects a suite that stops partway.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

    for (const [args, expected] of [
      [[thresholds, [low], null], /coverage 20% is below 95%/],
      [[thresholds, [good, stray], null], /in no project/],
      [[thresholds, [good], higherBase], /threshold 95% is below baseline 96%/],
      [[thresholds, [good], removedBase], /threshold 90% was removed/],
      [[thresholds, [good], path.join(dir, "missing-baseline.json")], /baseline file not found/],
      [[emptyProjects, [good], null], /defines no projects/],
    ]) {
      const result = runCoverage(...args);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, expected);
    }
  });
});

test("the local coverage gate refuses a threshold below main's, and works without git [COVERAGE-RATCHET]", () => {
  withTempDir("local-ratchet-", (dir) => {
    const git = (...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args]);
    const gate = () => spawnSync("make", ["-C", dir, "_coverage_check"], { encoding: "utf8" });
    const setThreshold = (demo) => writeJson(dir, "coverage-thresholds.json", { default_threshold: 90, projects: { "src/osprey/examples/demo": demo } });
    mkdirSync(path.join(dir, "scripts"));
    mkdirSync(path.join(dir, "target/coverage"), { recursive: true });
    copyFileSync(path.join(root, "Makefile"), path.join(dir, "Makefile"));
    copyFileSync(path.join(here, "coverage.mjs"), path.join(dir, "scripts/coverage.mjs"));
    writeJson(dir, "target/coverage/demo.json", { files: { [path.join(realpathSync(dir), "src/osprey/examples/demo/app.osp")]: { lines: { "1": 1 } } } });
    setThreshold(95);
    const archive = gate();
    assert.equal(archive.status, 0, `${archive.stdout}${archive.stderr}`);
    git("init", "--quiet");
    git("add", "coverage-thresholds.json");
    git("commit", "--quiet", "-m", "main");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    for (const [threshold, refused] of [[95, false], [96, false], [94, true]]) {
      setThreshold(threshold);
      const result = gate();
      assert.equal(result.status !== 0, refused, `${threshold}: ${result.stdout}${result.stderr}`);
      if (refused) assert.match(result.stderr, /threshold 94% is below baseline 95%/);
    }
  });
});

test("the duplication gate fails above the cap in .deslop.toml [REPO-DUPLICATION]", () => {
  withTempDir("deslop-gate-", (dir) => {
    copyFileSync(path.join(root, ".deslop.toml"), path.join(dir, ".deslop.toml"));
    const gate = () => spawnSync(path.join(root, "target/bin/deslop"), [".", "--nohtml", "--nojson", "--output", "target/report"], { cwd: dir, encoding: "utf8" });
    const source = readFileSync(path.join(here, "coverage.mjs"), "utf8");
    writeFileSync(path.join(dir, "one.mjs"), source);
    assert.equal(gate().status, 0, "one copy passes");
    writeFileSync(path.join(dir, "two.mjs"), source);
    assert.equal(gate().status, 3, "a second copy fails");
  });
});

test("lint refuses a pinned Deslop older than its latest release [REPO-DUPLICATION]", () => {
  withTempDir("deslop-pin-", (dir) => {
    const pinned = readFileSync(path.join(here, "install-deslop.sh"), "utf8").match(/^version=(.+)$/m)[1];
    const check = (reply) => {
      writeFileSync(path.join(dir, "curl"), `#!/bin/sh\n${reply}\n`, { mode: 0o755 });
      return spawnSync(path.join(here, "install-deslop.sh"), ["--check-latest"], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}` }, encoding: "utf8" });
    };
    const latest = (version) => check(`printf %s https://github.com/Nimblesite/Deslop/releases/tag/v${version}`);
    assert.equal(latest(pinned).status, 0);
    const behind = latest("999.0.0");
    assert.equal(behind.status, 1);
    assert.match(behind.stderr, new RegExp(`Deslop v${pinned} but v999\\.0\\.0 is out`));
    assert.notEqual(check("exit 22").status, 0, "a failed lookup is not a pass");
  });
  assert.match(readFileSync(path.join(here, "lint.sh"), "utf8"), /^scripts\/install-deslop\.sh --check-latest$/m);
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
      assert.match(result.stdout, /^8 checks, 0 failed$/m);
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
    const complete = run("tui", suite(11));
    assert.equal(complete.status, 0, complete.stdout);
    assert.match(complete.stdout, /6 checks, 0 failed/);
    for (const summary of [suite(10), suite(12), suite(11, 10), suite(11, 10, 1), suite(0), suite(40), "ok 1 - died here"]) {
      const partial = run("tui", summary);
      assert.equal(partial.status, 1, summary);
      assert.match(partial.stdout, /expected 11 passing tests/, summary);
      assert.match(partial.stdout, /6 checks, 2 failed/, summary);
    }
    // The to-do server's live journey needs the real binary, so only the suite and doctest lines are read here.
    const doctests = (n) => run("cleanarch_todo", `${suite(110)}\ndoctests: ${n} passed, 0 failed`).stdout;
    assert.match(doctests(22), /PASS cleanarch_todo suite \[gc\][\s\S]*PASS cleanarch_todo suite \[arc\][\s\S]*PASS cleanarch_todo doctests/);
    assert.match(doctests(21), /FAIL cleanarch_todo doctests\s+expected 22 passing doctests, got 21/);
    assert.doesNotMatch(doctests(21), /FAIL cleanarch_todo suite/);
    // Talon's run also counts the examples of @osprey/prop, whose own count is taken off.
    const talon = (total) => run("talon", `${suite(19)}\nEND\ncase "$1" in */prop) n=66 ;; *) n=${total} ;; esac\ncat <<END\ndoctests: $n passed, 0 failed`);
    assert.doesNotMatch(talon(73).stdout, /FAIL talon backend doctests/);
    assert.match(talon(72).stdout, /expected 7 passing doctests, got 6 \(72 run, 66 of them in \S+packages\/prop\)/);
  });
});

/** A git repository holding `files`, checked by check-sources.sh. */
function checkSources(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), text);
  }
  spawnSync("git", ["init", "-q", dir]);
  const result = spawnSync(path.join(here, "check-sources.sh"), { env: { ...process.env, OSPREY: osprey, CHECK_SOURCES_ROOT: dir }, encoding: "utf8" });
  return { status: result.status, output: result.stdout + result.stderr };
}

const manifest = (roots) => `[project]\nname = "demo"\nsource_roots = [${roots.map((root) => JSON.stringify(root)).join(", ")}]\ndefault_namespace = "demo"\n\n[lints]\nredundant-annotation = "deny"\n`;
const LIBRARY = "namespace lib;\nmodule Lib { export fn one() = 1 }\n";
const HELPER = "namespace helper;\nimport lib::Lib\nmodule Helper { export fn two() = satAdd(Lib::one(), 1) }\n";
const SUITE = "namespace demo;\nimport helper::Helper\ntest(\"two\", fn() => expect(Helper::two(), 2))\n";
/** A suite that compiles `shared/helper.osp` with the library that helper needs. */
const USER = { "lib/lib.osp": LIBRARY, "shared/helper.osp": HELPER, "app/main.osp": SUITE, "app/osprey.toml": manifest([".", "../lib", "../shared"]) };

test("check-sources.sh fails a source that only compiles inside somebody else's project [EXAMPLES-SOURCES]", () => {
  const owned = { ...USER, "shared/osprey.toml": manifest([".", "../lib"]) };
  for (const [name, files, expected] of [
    ["every source in a project that compiles it", owned, null],
    ["a shared file with no project", USER, /shared\/helper\.osp does not compile:[\s\S]*unknown import target `lib::Lib`/],
    ["a file its nearest project leaves out", { ...owned, "shared/osprey.toml": manifest(["other.osp", "../lib"]), "shared/other.osp": "namespace other;\nmodule Other { export fn f() = 1 }\n" }, /shared\/helper\.osp is never compiled by its project, shared\/osprey\.toml/],
    ["a project with an error", { ...owned, "app/main.osp": `${SUITE}fn broken() = nosuch\n` }, /app does not compile:[\s\S]*nosuch/],
    ["a missing package", { ...owned, "app/osprey.toml": manifest([".", "../lib", "../shared", "../gone"]) }, /app does not compile:[\s\S]*`\.\.\/gone` in osprey\.toml does not exist/],
    ["a project without the annotation lint", { ...owned, "app/osprey.toml": manifest([".", "../lib", "../shared"]).replace(/\n\[lints\][\s\S]*/, "") }, /app\/osprey\.toml must deny redundant-annotation/],
    ["no source at all", { "README.md": "# Empty\n" }, /found no Osprey source/],
  ]) withTempDir("sources-", (dir) => {
    const { status, output } = checkSources(dir, files);
    assert.equal(status, expected ? 1 : 0, `${name}: ${output}`);
    assert.match(output, expected ?? /3 sources and 2 projects checked, 0 failed/, name);
  });
});

test("osprey runs no test of a project that has an error [EXAMPLES-SOURCES]", () => {
  for (const [name, files, passes] of [
    ["clean", {}, true],
    ["an error in the suite", { "app/main.osp": `${SUITE}fn broken() = nosuch\n` }, false],
    ["an error in a shared file", { "shared/helper.osp": `${HELPER}fn broken() = nosuch\n` }, false],
    ["an error in a file the suite never uses", { "app/stray.osp": "namespace demo;\nimport nowhere::Thing\nmodule Stray { export fn f() = Thing::g() }\n" }, false],
    ["a missing source root", { "app/osprey.toml": manifest([".", "../lib", "../shared", "../gone"]) }, false],
  ]) withTempDir("broken-", (dir) => {
    checkSources(dir, { ...USER, ...files });
    const result = spawnSync(osprey, ["test", "."], { cwd: path.join(dir, "app"), env: { ...process.env, OSPREY_TEST_CACHE_DIR: path.join(dir, "cache") }, encoding: "utf8" });
    assert.equal(result.status === 0, passes, `${name}: ${result.stdout}${result.stderr}`);
    assert.equal(/^(not )?ok /m.test(result.stdout), passes, `${name}: ${result.stdout}`);
  });
});

test("http-journey.mjs prints a free port when its folder is reached through a link [EXAMPLES-SUITE]", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "osprey-link-"));
  try {
    symlinkSync(here, path.join(dir, "scripts"));
    for (const folder of [here, path.join(dir, "scripts")]) {
      const port = execFileSync("node", [path.join(folder, "http-journey.mjs")], { encoding: "utf8" });
      assert.match(port, /^\d+\n$/, `no port printed from ${folder}`);
      assert.ok(Number(port) > 0 && Number(port) < 65536, port);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
