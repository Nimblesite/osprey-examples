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

- ⏱️ [CI-PHASES] budget: each test job ≤ 15 min, whole run 15–20 min; over 20 → investigate. Slow suite → split it (matrix, shards), ❌ more time
- 🛑 [CI-PHASES], enforced by `scripts/ci-phases.py`: (1) build + analyze + security, cached, no tests → (2) parallel test shards on the cached Phase 1 build with coverage, ≤ 15 min each → (3) coverage gate reading reports only (`coverage-thresholds.json`) → one required `CI` check
- ⏱️ Target 5–20 min wall-clock for the whole run. Slow shard → split it, ❌ raise timeouts
- 🔐 Pin every GitHub Action to a commit SHA with its version in a comment. Pull requests run with `contents: read`
- 📌 Pin every downloaded tool with its SHA-256 (`scripts/osprey-version`, `scripts/osprey-pkg-version`, `scripts/install-deslop.sh`)
- 🧪 Every gate has passing and failing cases in `scripts/test-gates.mjs`
- 💰 Cache compiler, registry packages, Deslop binary and Cargo crates; never rebuild Phase 1 artifacts in Phase 2
