---
name: spec-check
description: "Finds disagreements between specs, plans, code, tests and READMEs, then brings them into line."
---

# Spec check 📐

1. 🧾 Collect cited IDs (`git grep -oE '\[[A-Z]+(-[A-Z0-9]+)+\]'`); each resolves to `docs/specs/` or [osprey's specs](https://github.com/Nimblesite/osprey/tree/main/docs/specs)
2. 📚 Verify `README.md`, each example's README, `docs/specs/`, and `scripts/test.sh` agree on what runs and against which Osprey version
3. ✅ Every requirement has an automated check; finished items are ticked or removed from `docs/plans/`
4. ⚔️ Fix the stale side immediately; language/runtime spec changes belong in osprey
5. 📋 Report every mismatch and fix
