---
name: release-review
description: Hostile review of this branch (or main HEAD) against the last release tag, hunting regressions, memory-safety holes, weakened tests and gates, and breaking each change by attack. Use for "release review", "adversarial review" or "regression review", and at step 3 of /release.
---
# Release Review 🕵️

🔄 **[TMC-SYNC](../../../AGENTS.md):** read TMC every 5 minutes in a loop; joining mid-way → read the captain's plan, claim an `open:` job, start now; plan shows your step, report each step to the captain, move only on its `GO`.

Assume the release is broken and prove where. A clean verdict needs evidence for every file, not an absence of findings.

1. 📊 `git fetch --tags && git diff <last tag>...HEAD --stat`. Read **every** changed file beside its old version (`git show <tag>:<path>`), riskiest first: `scripts/test.sh`, `.github/workflows/*.yml`, `Makefile`, `scripts/coverage.mjs`, `scripts/ci-phases.py`, server examples (`cms`, `talon`, `statefulhttp`, `cleanarch_todo`), and goldens. ❌ sampling.
2. 🔒 Memory safety first: GC vs ARC parity, untrusted HTTP/path input (`cms`, `talon`, `statefulhttp`), ARC leak checks (`profiling/words.osp`), no silent fallbacks or panics ([FAILURE-EXPLICIT]).
3. 🚨 Every removed guard, error path, default, `Result` or effect handler is guilty until proven safe.
4. 🧪 Weakened proof is a regression: deleted or skipped tests (`--diff-filter=D`), dropped assertions or permutations, loosened `.expectedoutput` goldens, lowered `coverage-thresholds.json`, raised `.deslop.toml`, new `if:` skips, raised timeouts, lint suppressions, or broken osprey canary interface ([EXAMPLES-CANARY]).
5. ⚔️ **Attack every behaviour change:** test edge inputs (broken workflows, lowered thresholds, unmapped files, missing cached builds, unsafe paths, malformed payloads) with real commands. ❌ full CI.
6. 🔌 Wiring: Makefile target → CI job → required `CI` check; `release.yml` verifying squash-merged PR CI; zero git hooks.
7. ✅ Confirm each finding: input → wrong output, with the command. Unproven → keep attacking or drop it.
8. 📋 Report severity first, each with its repro, plus the full file list reviewed. Any confirmed regression blocks the release.
9. 🤖 Pi: ALWAYS `zai/glm-5.4`. You launched it, you own its output: confirm every claim yourself.
