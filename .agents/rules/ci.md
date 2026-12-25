---
trigger: glob
description: "CI, scripts and make targets"
globs: ".github/**, Makefile, scripts/**, coverage-thresholds.json"
paths:
  - ".github/**"
  - "Makefile"
  - "scripts/**"
  - "coverage-thresholds.json"
---

# CI and build 🚦

- 🛑 [CI-PHASES], enforced by `scripts/ci-phases.py`: (1) `lint` + `security` + `build` (cached artifacts, no tests) → (2) parallel `test` shards on the cached Phase 1 build with coverage (`actions/cache/restore`, no rebuild), ≤ 15 min each → (3) `coverage` gate reading reports only (`coverage-thresholds.json` + `[COVERAGE-RATCHET]` against `origin/main`) → one required `CI` check
- ⏱️ Budget: each test job ≤ 15 min, whole run 5–20 min; over 20 → investigate. Slow suite → split it (matrix, shards), ❌ raise timeouts
- 🔐 Pin every GitHub Action to a commit SHA with its version in a comment. Pull requests run with `contents: read`
- 📌 Pin every downloaded tool with its hardcoded SHA-256 (`scripts/osprey-version`, `scripts/osprey-pkg-version`, `scripts/install-deslop.sh`)
- 🧪 Every gate has passing and failing cases in `scripts/test-gates.mjs`; the fake-proof checks' are in `scripts/proof-guard.test.sh` and `scripts/hollow-assertions.test.sh` ([PROOF-GUARD])
- 💰 Cache compiler, registry packages, Deslop archive and Cargo crates in Phase 1; restore read-only in Phase 2; skip unused runner setups and empty LFS fetches
