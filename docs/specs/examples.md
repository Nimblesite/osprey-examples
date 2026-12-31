# Osprey Examples

## What earns a place — [EXAMPLES-BAR]

An example teaches one lesson or shows something no other example does, and its README opens with that lesson and how to run it. Smoke tests, near-duplicates and demos with nothing to teach are deleted, not kept.

## Checks — [EXAMPLES-SUITE]

`scripts/test.sh COMPILER [example...]` runs one function per example folder, named after it. Each program or project builds to a native binary with warnings as errors (`--compile --warnings-as-errors`) under GC and ARC — and under `--memory=ownership` for ownership-clean examples (`projects/four_flavors`, `handlers/open-rows.{osp,ospml}`, `handlers/staging-scope.osp`, `profiling/{busy,words}.osp`) — or is checked for its target where it needs a host (`--check`: the iPhone app for `macos`, `ios-sim` and `ios` under ARC). Each golden (`*.expectedoutput`, `expectedoutput`) matches the program's output byte for byte; each `osprey test` suite (`cleanarch_todo`, `cms`, `graphics`, `projects/four_flavors`, `statefulhttp/client`, `talon/backend`, `tui`, and `scripts/prop_assert`, the property helpers the others share) reports `# tests=N passed=N failed=0 skipped=0` with N equal to the count `scripts/test.sh` pins, so a suite that stops partway fails whatever its exit code ([osprey#864](https://github.com/Nimblesite/osprey/issues/864)), and exercises `@osprey/prop` invariants and planted-bug checks; `osprey --doctests` passes with the pinned count of each project's own examples (those in a package it compiles are counted apart) on `cleanarch_todo` and `talon/backend/test`; and each server E2E journey (`cms` API journey and `statefulhttp` live HTTP journey) passes under GC and ARC. `scripts/test.sh --build` compiles binaries and pre-builds test suites into `target/test-cache/`; `scripts/test.sh --run-cached` executes against those cached artifacts without recompiling. The last line is `<n> checks, <m> failed` and the script fails unless m is 0. `make lint` fails an example folder with no function or no README.

The AST map ([AST-COMPARE-MAP], its [README](../../src/osprey/examples/ast_map/README.md)) is checked by compiling and running `ast-map.py` under GC and ARC with the default heap: every node of the five models is filed under exactly one concept, and every probe compiles as `concepts.txt` says. It reads Osprey's `ast.td` at the released tag in `scripts/osprey-version`.

## Every source is checked — [EXAMPLES-SOURCES]

`scripts/check-sources.sh` runs in `lint` and compiles every Osprey source git does not ignore (`.osp`, `.ospml`, `.py`, `.ts`) with `--check --analyse --warnings-as-errors`: in the project of the nearest `osprey.toml` above it, or on its own when there is none. It fails on any error, on a source its nearest project never compiles, and on a project that does not deny `redundant-annotation`. So a shared file needs its own `osprey.toml` naming what it imports: `scripts/prop_assert`, `graphics/base`, `tensor_backends/model` and `tensor_backends/python` each have one. v0.51.3 shipped with eight such files unchecked, because lint only visited projects.

`scripts/test-gates.mjs` plants each fault and requires the refusal. It also requires `osprey test` to run no test of a project that has an error, wherever the error is.

`scripts/prop_assert/refused` holds five cases the property helpers must fail; `scripts/test.sh` requires all five to fail, so a helper that lets a false law through fails CI.

## Graphics without a GPU — [EXAMPLES-GRAPHICS-HEADLESS]

`src/osprey/examples/graphics/headless/bridge.c` defines the six `osp_gfx_*` imports with no window. `scripts/test.sh` links the unchanged scenes against it, runs 660 frames of a stepped clock under GC and ARC, and compares every sampled shader slot, plus a count and digest of every value pushed on every frame, with the scene's `headless.expectedoutput`. It checks the Osprey side of a scene, not the Metal or Direct3D bridge or the shaders. `graphics/test` checks the maths the scenes share at angles no frame reaches, below zero and past a full turn, against values worked out by hand.

## Live server journeys — [EXAMPLES-SUITE]

`scripts/test-statefulhttp.mjs`, `scripts/test-talon.mjs` and `scripts/test-cleanarch.mjs` start each compiled server under GC and ARC and drive it over loopback HTTP, sharing `scripts/http-journey.mjs`. The Talon journey runs after the server's own tour and pins the status, JSON body and headers of every route: the refusals in the order the API checks them, account ids 0 and one past the last, a withdrawal and a transfer of exactly the balance and of one cent more, an escaped owner name, the preflight, the journal newest first, its 50-row cap, and the request count printed on exit. The task-board journey also pins everything the server prints and writes to its log file, the snapshot when the gauge passes its 28-block cap, a write that fails, and a second server refused the taken port. The Clean Architecture journey runs one 40-request session over every route of the to-do API and pins each status, content type, `Location` header and body, then the server's whole log: one request line per command that reached the pipeline, none for a request the edge refused, and one event line for the single completion.

Talon's ten `Verdict` cases are registered through `Verdicts::reported`, which also fails the case through `check`: Osprey reports a `Fail` from a module's case as `ok` ([osprey#883](https://github.com/Nimblesite/osprey/issues/883)).

## Compiler-checked ranges — [EXAMPLES-BOUNDED]

`projects/four_flavors` puts all four modules under the `@osprey/bounded` discipline (`types=bounded`), locked in `scripts/packages/osprey.lock` and laid by `scripts/osprey-packages.sh`. `Units::cents`, `Tax::with_tax`, `Rounding::nearest` and `Pricing::price` each bound their parameters (natural numbers, a positive step), and `cents` and `with_tax` promise result ranges that the next call in `price` accepts. The project and its test suite depend on the package by path, so every caller is checked.

`scripts/test.sh` plants six bugs in a copy of the project and requires `--check` to fail with the exact diagnostic for each: a zero step, a negative price, tax before cents, a result promise that is too narrow, a price with no range (`bounded/unknown`), and an input range wider than the result promise covers. A planted edit that changes nothing fails the check.

The discipline's interval arithmetic gives no range to `a % b` unless `a` is known to be non-negative ([osprey#880](https://github.com/Nimblesite/osprey/issues/880)), and cannot relate `value % step` to `value`, so results that depend on those carry no range.

## Three-phase CI — [CI-PHASES]

`.github/workflows/ci.yml` keeps three non-overlapping phases, enforced by `scripts/ci-phases.py`:

1. **Build, analyze and cache:** `lint`, `security` and `build` (Linux and macOS) run in parallel with no tests and timeouts ≤ 15 minutes. `build` caches tools per OS, compiles every native binary, pre-builds all 8 test suites with coverage instrumentation, and uploads them as run artifacts.
2. **Parallel tests with coverage:** `test` fans out across three Linux shards (`suites`, `programs`, `apps`) and one macOS job that runs every example, because waiting for macOS runners takes longer than the tests; it restores Phase 1's tool cache read-only (`actions/cache/restore`), executes directly on Phase 1's cached build artifacts without recompiling, and uploads Linux `coverage-*` JSON reports from every shard. Each job stays within a 15-minute timeout so the full pipeline finishes within 5–20 minutes.
3. **Coverage gate:** `coverage` reads only the uploaded coverage JSON reports and enforces `coverage-thresholds.json` with `--baseline` against `origin/main` via `scripts/coverage.mjs` (`[COVERAGE-RATCHET]`).

Then `CI` requires every job and summarizes run duration against the 20-minute budget.

## Coverage gate — [EXAMPLES-COVERAGE] [COVERAGE-RATCHET]

`coverage-thresholds.json` is the single source of truth for minimum line coverage of every tested example project (`cleanarch_todo`, `cms`, `graphics/base`, `projects/four_flavors`, `statefulhttp/client`, `talon/backend`, `tui`) and of `scripts/prop_assert`. Thresholds only ratchet up: `scripts/coverage.mjs --baseline` fails any PR that lowers a line-coverage threshold or drops a project relative to `origin/main`, in CI and in `make test` and `make ci` alike (a release archive has no git history to compare with), and fails on any project below its threshold or missing report.

## No fake proofs — [PROOF-GUARD]

Two checks run in `lint` and fail the build. The same scripts sit in every Nimblesite repository.

- `scripts/proof-guard.sh` fails on a proof file (Lean, SMT, TLA+, Dafny, Muro, Why3 or Coq) with no line in `scripts/proof-guard/manifest.txt`, or whose line does not hold. A line names the shipped file the proof is about, and CI has to audit the proof with Lean. It also fails on a line in a document that claims a proof and does not name the tied proof file, by its path or by an end of the path that no other file has. `scripts/proof-guard/allow.txt` explains the sentences that claim nothing: each entry names one file and a phrase in it, and an entry that matches nothing fails.
- `scripts/hollow-assertions.sh` fails on an assertion that passes whatever the code does, such as `assert(true)`.

`scripts/proof-guard.test.sh` and `scripts/hollow-assertions.test.sh` plant each fake in a small repository and require the check to refuse it. This repository has no proof files. The first one added also needs the Lean auditor, `proof-guard/Audit.lean`, from osprey-native.

A green guard does not make a sentence true. Three things still need a reader: a sentence that names a tied proof file is taken at its word; in a document that `allow.txt` counts by lines, an edit to a counted line goes unnoticed; and `scripts/hollow-assertions.sh` reads one line at a time, so it misses an assertion that compares two constants the test itself typed.

## Released tools only — [REPO-SPLIT]

The compiler is the release at `scripts/osprey-version`, checked against `scripts/osprey-version.sha256`; `@osprey/express`, `@osprey/json` and `@osprey/prop` come from the registry, pinned by `scripts/packages/osprey.lock` and laid into gitignored `src/osprey/packages/` by `scripts/osprey-packages.sh`, where each example's source roots name them. Nothing reads an osprey checkout.

## Osprey flavors — [REPO-OSPREY-FLAVORS]

Standalone Python and TypeScript source, including inline scripts, is prohibited. Use Osprey's Python flavor with `# osprey: flavor=python` or its TypeScript flavor with `// osprey: flavor=typescript`. Lint requires the matching declaration on tracked source files. The AST comparison uses the foreign compilers as tools.

## Duplication — [REPO-DUPLICATION]

The repository-wide Deslop cap lives in `.deslop.toml` and can only decrease. `make lint` measures with the release pinned in `scripts/install-deslop.sh` and fails when a newer Deslop is out, so CI and the editor always show the same figure. Share repeated implementation and test code while preserving each example's lesson and every checked scenario.

## The canary in osprey — [EXAMPLES-CANARY]

osprey's CI checks out this repository's `main` and runs `make setup COMPILER=...` and `scripts/test.sh` with its own compiler and `OSPREY_AST` set to its own `ast.td`, so a compiler change that breaks an example, or an AST change the map does not file, is caught before it merges. The paths here match osprey's (`src/osprey/examples/<name>`), so osprey lays these files back over its checkout for its own tests that read them (the compiler, formatter and language server use Talon Bank's server, `tensor_backends` and the graphics scenes as fixtures), and Osprey Native lays its Talon app and CMS editor beside them. A change in osprey that turns the canary red is fixed here on `main` first.
