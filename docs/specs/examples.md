# Osprey Examples

## What earns a place — [EXAMPLES-BAR]

An example teaches one lesson or shows something no other example does, and its README opens with that lesson and how to run it. Smoke tests, near-duplicates and demos with nothing to teach are deleted, not kept.

## Checks — [EXAMPLES-SUITE]

`scripts/test.sh COMPILER [example...]` runs one function per example folder, named after it. Each program or project builds to a native binary with warnings as errors (`--compile --warnings-as-errors`) under GC and ARC, or is checked for its target where it needs a host (`--check`: the graphics scenes under GC and ARC, and the iPhone app for `macos`, `ios-sim` and `ios` under ARC); each golden (`*.expectedoutput`, `expectedoutput`) matches the program's output byte for byte under GC and ARC; each `osprey test` suite reports `# tests=N passed=N failed=0 skipped=0` with N above zero; and each server E2E journey (`cms` API journey and `statefulhttp` live HTTP journey) passes under GC and ARC. `scripts/test.sh --build` compiles binaries and pre-builds test suites into `target/test-cache/`; `scripts/test.sh --run-cached` executes against those cached artifacts without recompiling. The last line is `<n> checks, <m> failed` and the script fails unless m is 0. `make lint` fails an example folder with no function or no README.

The AST map ([AST-COMPARE-MAP], its [README](../../src/osprey/examples/ast_map/README.md)) is checked by compiling and running `ast-map.py` under GC and ARC with the default heap: every node of the five models is filed under exactly one concept, and every probe compiles as `concepts.txt` says. It reads Osprey's `ast.td` at the released tag in `scripts/osprey-version`.

## Three-phase CI — [CI-PHASES]

`.github/workflows/ci.yml` keeps three non-overlapping phases, enforced by `scripts/ci-phases.py`:

1. **Build, analyze and cache:** `lint`, `security` and `build` (Linux and macOS) run in parallel with no tests and timeouts ≤ 15 minutes. `build` caches tools per OS, compiles every native binary, pre-builds test suites with coverage instrumentation, and uploads them as run artifacts.
2. **Parallel tests with coverage:** `test` fans out across Linux and macOS shards (`suites`, `programs`, `apps`), restores Phase 1's tool cache read-only (`actions/cache/restore`), and executes directly on Phase 1's cached build artifacts without recompiling. Each job stays within a 15-minute timeout so the full pipeline finishes within 5–20 minutes.
3. **Coverage gate:** `coverage` reads only the uploaded coverage JSON reports and enforces `coverage-thresholds.json` with `--baseline` against `origin/main` via `scripts/coverage.mjs` (`[COVERAGE-RATCHET]`).

Then `CI` requires every job and summarizes run duration against the 20-minute budget.

## Coverage gate — [EXAMPLES-COVERAGE] [COVERAGE-RATCHET]

`coverage-thresholds.json` is the single source of truth for minimum line coverage of every tested example project (`cleanarch_todo` and `talon/backend`). Thresholds only ratchet up: `scripts/coverage.mjs --baseline` fails any PR that lowers a threshold or drops a project relative to `origin/main`, and fails on any project below its threshold or missing report.

## Released tools only — [REPO-SPLIT]

The compiler is the release at `scripts/osprey-version`, checked against `scripts/osprey-version.sha256`; `@osprey/express` and `@osprey/json` come from the registry, pinned by `scripts/packages/osprey.lock` and laid into gitignored `src/osprey/packages/` by `scripts/osprey-packages.sh`, where each example's source roots name them. Nothing reads an osprey checkout.

## Osprey flavors — [REPO-OSPREY-FLAVORS]

Standalone Python and TypeScript source, including inline scripts, is prohibited. Use Osprey's Python flavor with `# osprey: flavor=python` or its TypeScript flavor with `// osprey: flavor=typescript`. Lint requires the matching declaration on tracked source files. The AST comparison uses the foreign compilers as tools.

## Duplication — [REPO-DUPLICATION]

The repository-wide Deslop cap lives in `.deslop.toml` and can only decrease. Share repeated implementation and test code while preserving each example's lesson and every checked scenario.

## The canary in osprey — [EXAMPLES-CANARY]

osprey's CI checks out this repository's `main` and runs `make setup COMPILER=...` and `scripts/test.sh` with its own compiler and `OSPREY_AST` set to its own `ast.td`, so a compiler change that breaks an example, or an AST change the map does not file, is caught before it merges. The paths here match osprey's (`src/osprey/examples/<name>`), so osprey lays these files back over its checkout for its own tests that read them (the compiler, formatter and language server use Talon Bank's server and the graphics scenes as fixtures), and Osprey Native lays its Talon app and CMS editor beside them. A change in osprey that turns the canary red is fixed here on `main` first.
