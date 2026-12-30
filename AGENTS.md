# AGENTS.md 🦅

**Osprey Examples:** programs that show what [Osprey](https://github.com/Nimblesite/osprey) is for. The AST map, the Clean Architecture to-do port, the Git CMS, Talon Bank's server, the graphics scenes, the iPhone counter, the effect handlers beside Koka and OCaml, the tensor backends, the four-flavor project, the stateful HTTP server, the TUI API browser and the profiling programs. They moved out of osprey, which keeps the language, the toolchain and its test fixtures.

## 🎯 What this repository promises
- 🏆 **Every example earns its place.** It teaches one lesson or shows something no other example does; its README says which. ❌ smoke tests, near-duplicates or demos nobody would show a colleague: delete them
- 🧪 **Every example is checked.** `scripts/test.sh` builds each with warnings as errors under GC and ARC, compares each golden byte for byte, runs every suite with coverage and runs every E2E journey ([EXAMPLES-SUITE]). An example with no check is not finished
- 🐤 **Osprey runs the same checks as a canary** against its own compiler before a change merges ([EXAMPLES-CANARY]). Keep `make setup`, `scripts/test.sh COMPILER [example...]` and its last line, `<n> checks, 0 failed`, stable

## 🏗️ Workspace
- 📍 Released Osprey only: the compiler at `scripts/osprey-version`, `@osprey/bounded`, `@osprey/express`, `@osprey/json` and `@osprey/prop` from the registry (`scripts/packages/osprey.lock`), laid into gitignored folders. ❌ read or copy an osprey checkout; the AST map reads osprey's `ast.td` at the released tag
- 🧭 Paths match osprey's (`src/osprey/examples/<name>`), so Osprey Native lays its Talon app and CMS editor beside them and osprey lays these back for the tests that read them
- 🎯 Standard public targets are `make setup`, `make build`, `make test`, `make lint`, `make ci` and `make clean`. Use `ONLY="handlers talon"` to narrow a build or test. Maintainer targets start with `_`.
- 🐛 A compiler or runtime bug → an issue on [osprey](https://github.com/Nimblesite/osprey/issues) with a repro. ❌ work around it silently
- 🧾 Specs and plans: `docs/`. Cite IDs (`[EXAMPLES-SUITE]`, `[CI-PHASES]`, `[EXAMPLES-COVERAGE]`). Language and runtime specs stay in osprey
- 🚫📦 No build output in git ([REPO-NO-ARTIFACTS]). Media in Git LFS, without hooks: after `git push`, run `git lfs push origin <branch>`

## 🔒 Safety
- 1️⃣ Memory safety first, 0️⃣ tolerance: an ARC-only failure is a memory-safety bug until proven otherwise
- 🛑 Osprey never panics, aborts or exits: every failure is `Result` or a handled effect ([FAILURE-EXPLICIT])
- 🟥 Any compiler warning fails CI. ❌ silence one

## 🧪 Tests & CI
- ✅ Many inputs, many assertions, end to end. Test before fix. ❌ weaken, skip or delete a check
- 🚦 Three CI phases, never mixed ([CI-PHASES], enforced by `scripts/ci-phases.py`): (1) `lint` + `security` + `build` (cached artifacts, no tests) → (2) parallel `test` shards on the cached Phase 1 build with coverage, ≤ 15 min each → (3) `coverage` threshold gate (`coverage-thresholds.json`) → one required `CI` check, ≤ 20 min total. ❌ weaken a gate or timeout
- 📊 Coverage thresholds in `coverage-thresholds.json` only ratchet up ([EXAMPLES-COVERAGE])

## 🧯 No fake proofs, no overfitting ([PROOF-GUARD])
- 📐 A proof covers shipped code or it is deleted. What is shown about a hand-written copy or model counts for nothing until a test replays the model's printed cases on the shipped function. ❌ relabel a fake ("a model", "a sketch"): delete it and every claim that rests on it
- 🧪 ❌ a test that cannot fail: `assert(true)`, a swallowed error, an expected value computed by the code under test
- 🥇 ❌ a golden recorded from our own output and presented as upstream truth: say where each expected value comes from
- 🎯 ❌ behaviour keyed on a name, a literal or a test input to make a check pass: fix the rule, not the case
- 🚦 CI fails on each: `scripts/proof-guard.sh` (a proof file nothing ties to shipped code, a document that claims a proof and names no proof file) and `scripts/hollow-assertions.sh`. ❌ a line in `scripts/proof-guard/allow.txt` to keep a real claim. A fake got through → plant it in the guard's test first

## ✍️ Code
- 🐛 Duplication and dead code are bugs ([deslop](https://deslop.live/docs/for-ai/)): check `find-similar` before authoring, `rescan` + `top-offenders` after editing, and ratchet `.deslop.toml` down ([REPO-DUPLICATION])
- 📏 Files < 500 LOC, functions < 20 LOC. Pure functions, immutable types
- 🚫 Standalone Python and TypeScript source are banned, including inline scripts. Use Osprey's Python or TypeScript flavor for those scripts ([REPO-OSPREY-FLAVORS]). Use shell for tool orchestration.
- 📦 Minimize dependencies

## 🤝 Workflow
- 🤖 Act autonomously; do not pause to ask questions. Auto-memory is off (`.claude/settings.local.json`) — all durable rules live here and in `docs/`
- 🔒 [Repository settings](.github/repository-settings.json) record the AgentPMO GitHub settings. The default branch requires an up-to-date pull request and the `CI` check.
- 🌿 Work on one feature branch at a time. Never push directly to `main`. Own opened PRs until green and merged.
- 🏷️ TMC names = repo + harness + number (`OspreyExamplesAntigravity1`)
- 🚧 **All agents are the gate ([RELEASE-SIGN-OFF]).** Every agent is officially RESPONSIBLE for regressions and for any weakening of verification, whoever wrote them. Nothing merges for a release or gets tagged without every agent's sign-off on that exact commit, never fewer than 2 ([release skill](.agents/skills/release/SKILL.md))
- 🚢 **One pusher:** only the holder of the TMC lock `captain:osprey-examples` pushes (`/submit-pr`; `factory:<F>` inside a `/factory` loop); everyone else commits locally and sends it the SHA. ❌ subagents, linked worktrees, git hooks
- 🔄 **[TMC-SYNC]:** read TMC every turn and at least every 5 minutes (a loop, also while waiting on CI). Your `plan` says `<skill> <step>: <what> @ <SHA>`; on finishing a step send the captain `STEP <skill>/<step> <name> PASS|FAIL|DONE @ <SHA>`. The captain's plan is the process state (`current_task` = `<step> | open: <jobs> | next: <step>`); joining mid-way → claim an `open:` job and start. Only the captain moves the group on with `GO <skill>/<step> @ <SHA>`
- 🤖 Legwork → pi: ALWAYS `zai/glm-5.4`. You launched it, you own its output: fix whatever it breaks
- 🙅 Never commit as co-author
