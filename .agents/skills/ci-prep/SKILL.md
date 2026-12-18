---
name: ci-prep
description: "Runs this repository's CI locally and fixes what fails. Use before pushing or when CI is red."
---

# CI prep 🚦

1. 🔴 Red on GitHub → `gh run view <id> --log-failed`
2. 📖 Read `.github/workflows/ci.yml`, then `make ci`
3. 🔧 Fix the cause. ❌ skips or weakened checks to get green
4. 📋 Report each step: pass, fail or fixed
