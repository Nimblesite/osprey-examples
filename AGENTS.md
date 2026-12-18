# AGENTS.md 🦅

**Osprey Examples:** programs that show what [Osprey](https://github.com/Nimblesite/osprey) is for. The AST map, the Clean Architecture to-do port, the Git CMS, Talon Bank's server, the graphics scenes, the iPhone counter, the effect handlers beside Koka and OCaml, the tensor backends, the four-flavor project, the stateful HTTP server, the TUI API browser and the profiling programs. They moved out of osprey, which keeps the language, the toolchain and its test fixtures.

## 🎯 What this repository promises
- 🏆 **Every example earns its place.** It teaches one lesson or shows something no other example does; its README says which. ❌ smoke tests, near-duplicates or demos nobody would show a colleague: delete them
- 🧪 **Every example is checked.** `scripts/test.sh` builds each with warnings as errors under GC and ARC, compares each golden byte for byte and runs each suite ([EXAMPLES-SUITE]). An example with no check is not finished
- 🐤 **Osprey runs the same checks as a canary** against its own compiler before a change merges ([EXAMPLES-CANARY]). Keep `scripts/test.sh COMPILER [example...]` and its last line, `<n> checks, 0 failed`, stable

## 🏗️ Workspace
- 📍 Released Osprey only: the compiler at `scripts/osprey-version`, `@osprey/express` and `@osprey/json` from the registry (`scripts/packages/osprey.lock`), laid into gitignored folders. ❌ read or copy an osprey checkout; the AST map reads osprey's `ast.td` at the released tag
- 🧭 Paths match osprey's (`src/osprey/examples/<name>`), so Osprey Native lays its Talon app and CMS editor beside them and osprey lays these back for the tests that read them
- 🎯 Public targets are `make build`, `make test`, `make ci` and `make lint`. Use `ONLY="handlers talon"` to narrow a build or test. Maintainer targets start with `_`.
- 🐛 A compiler or runtime bug → an issue on [osprey](https://github.com/Nimblesite/osprey/issues) with a repro. ❌ work around it silently
- 🧾 Specs and plans: `docs/`. Cite IDs (`[EXAMPLES-SUITE]`). Language and runtime specs stay in osprey
- 🚫📦 No build output in git ([REPO-NO-ARTIFACTS]). Media in Git LFS, without hooks: after `git push`, run `git lfs push origin <branch>`

## 🔒 Safety
- 1️⃣ Memory safety first, 0️⃣ tolerance: an ARC-only failure is a memory-safety bug until proven otherwise
- 🛑 Osprey never panics, aborts or exits: every failure is `Result` or a handled effect ([FAILURE-EXPLICIT])
- 🟥 Any compiler warning fails CI. ❌ silence one

## 🧪 Tests
- ✅ Many inputs, many assertions, end to end. Test before fix. ❌ weaken, skip or delete a check
- 🚦 CI = lint → every check on Linux and macOS → one required `CI` check. ❌ weaken a gate or timeout

## ✍️ Code
- 🐛 Duplication and dead code are bugs ([deslop](https://deslop.live/docs/for-ai/))
- 📏 Files < 500 LOC, functions < 20 LOC. Pure functions, immutable types
- 🚫 Standalone Python and TypeScript source are banned, including inline scripts. Use Osprey's Python or TypeScript flavor for those scripts ([REPO-OSPREY-FLAVORS]). Use shell for tool orchestration.
- 📦 Minimize dependencies

## 🤝 Workflow
- 🔒 [Repository settings](.github/repository-settings.json) record the AgentPMO GitHub settings. The default branch requires an up-to-date pull request and the `CI` check.
- 🏷️ TMC names = repo + harness + number (`OspreyExamplesClaude1`)
- 🚢 Only the holder of the TMC lock `branch:<name>` pushes. ❌ subagents, linked worktrees, git hooks
- 🙅 Never commit as co-author
