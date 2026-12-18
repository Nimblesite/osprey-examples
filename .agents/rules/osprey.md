---
trigger: glob
description: "Writing example programs"
globs: "src/osprey/**/*.osp, src/osprey/**/*.ospml, src/osprey/**/*.py, src/osprey/**/*.ts"
paths:
  - "src/osprey/**/*.osp"
  - "src/osprey/**/*.ospml"
  - "src/osprey/**/*.py"
  - "src/osprey/**/*.ts"
---

# Writing example programs

- An example is read by people learning Osprey: name things for what they mean, keep the lesson at the top of the README, and show the idiomatic form, not a workaround
- Effects for every side effect the example is about; handlers decide where state and I/O live
- Every failure is a `Result` or a handled effect; ❌ panics, sentinel values or ignored errors ([FAILURE-EXPLICIT])
- Drop every type annotation the compiler can infer
- Language reference: [ospreylang.dev](https://www.ospreylang.dev/docs/); specs live in [osprey's docs/specs](https://github.com/Nimblesite/osprey/tree/main/docs/specs)
