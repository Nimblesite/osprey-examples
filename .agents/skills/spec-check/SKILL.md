---
name: spec-check
description: "Finds disagreements between specs, plans, code, tests and READMEs, then brings them into line."
argument-hint: "[optional spec ID or path filter]"
---

# Spec check 📐

1. 🧾 Collect cited IDs (`git grep -oE '\[[A-Z]+(-[A-Z0-9]+)+\]'`); each resolves to `docs/specs/` or [osprey's specs](https://github.com/Nimblesite/osprey/tree/main/docs/specs). IDs are hierarchical and never numbered
2. 📚 Compare each spec section with its code, its tests and the docs that describe it: `README.md`, each example's README and `scripts/test.sh` agree on what runs and against which Osprey version
3. ⚖️ **Decide which side is wrong:** not built yet → keep the spec, record the gap in its plan. Spec asks for what nobody needs → change the spec. Code breaks a sound spec → `/fix-bug`. Stale test or doc → fix it. Missing ID → cite it in the code and the test
4. ✅ Every requirement has an automated check; finished items are ticked in `docs/plans/`, and `/verify-release` removes them
5. ✂️ Keep a spec you edit short: behaviour, not trivia. Language and runtime spec changes belong in osprey
6. 📋 Report every mismatch, the side you changed and why, and any gap left
