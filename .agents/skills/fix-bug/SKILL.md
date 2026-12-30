---
name: fix-bug
description: "Fixes an example's bug test-first. Use when the user reports a bug, wrong output or something broken in an example."
---

# Fix a bug 🐛

1. 🔍 Reproduce on the released compiler: `make test ONLY="<example>"`. State input → wrong output; find the root cause
2. 🧭 The example, or the compiler? The same failure in a ten-line program → issue on `Nimblesite/osprey` with that repro
3. 🧪 Add the case to the example's suite or golden (many inputs, many assertions). A script or gate bug → its case in `scripts/test-gates.mjs`
4. 🔴 Run only that test; it must fail because of the bug
5. 🔧 Fix the root cause with the smallest diff. ❌ change the test to pass
6. 🟢 Rerun it, then the example it belongs to. ❌ `make ci` or a whole `make test` mid-item: they run in `/submit-pr`, alongside CI
7. 📋 Report cause, fix and test. Can't write a test → say why, fix anyway with a repro
