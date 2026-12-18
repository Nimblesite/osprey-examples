---
name: fix-bug
description: "Fixes an example's bug test-first. Use when the user reports a bug, wrong output or something broken in an example."
---

# Fix a bug 🐛

1. 🔍 Reproduce on the released compiler: `make test ONLY="<example>"`
2. 🧭 The example, or the compiler? The same failure in a ten-line program → issue on `Nimblesite/osprey` with that repro
3. 🧪 Add the case to the example's suite or golden and see it fail
4. 🔧 Fix with the smallest diff. 🟢 `make test ONLY="<example>"`
5. 📋 Report cause, fix and test
