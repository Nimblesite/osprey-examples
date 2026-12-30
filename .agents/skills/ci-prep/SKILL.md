---
name: ci-prep
description: Runs this repo's full CI suite locally, split across agents and timed, alongside the PR's CI, and fixes what fails without ever holding a push. Use before pushing, while a PR's CI runs (/submit-pr), when CI is red, or when the user says "fix ci". Pass --failing to start from the GitHub logs.
---
# CI Prep 🚦

🔄 **[TMC-SYNC](../../../AGENTS.md):** read TMC every 5 minutes in a loop; joining mid-way → read the captain's plan, claim an `open:` job, start now; report each step to the captain, move only on its `GO`.

🛑 **Run it all, block nothing.** Every CI job's `make` target runs locally alongside the PR's CI. ❌ holding a push until it finishes: a found fix goes to the captain at once.

1. 🔴 `--failing` → `gh run view <id> --log-failed` for EVERY failed job; list every failure (test, file, line, error). Fix them all, not just the first
2. 📖 Re-read `.github/workflows/*.yml` and the `ci:` recipe in the [`Makefile`](../../../Makefile) every time. ❌ assume the steps
3. ⚡ **Fastest first, before any test:** `make lint` (every source compiled, links, Deslop, gate tests, clippy) → `make build`. A red here is fixed and sent at once
4. 🏃 Then the tests on that build, shortest shard first, or your assigned shards: `make _test_cached ONLY="<examples>"` with the shard lists in `ci.yml`, each under `time`; last, after a whole run, the gate as CI runs it: `mkdir -p target && git fetch -q origin main && git show FETCH_HEAD:coverage-thresholds.json > target/main-thresholds.json && make _coverage_check BASELINE=target/main-thresholds.json`. A target over half its CI `timeout-minutes` is red: split it ([CI-PHASES])
5. 🔧 A red → run just that test, fix the root cause, rerun it, send the SHA at once; the suite keeps running. ❌ suppressions, skipped tests, dropped assertions, weaker gates, raised timeouts, reruns
6. 🪟 A platform this machine can't run (Linux on a Mac, macOS on Linux) → nearest equivalent, and read its CI log first
7. 📋 Post: "<check> PASS|FAIL <SHA> <minutes>"
8. 🤖 Pi: ALWAYS `zai/glm-5.4`. You launched it, you own its output: review every line and fix whatever it breaks
