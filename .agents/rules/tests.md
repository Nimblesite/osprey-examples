---
trigger: glob
description: "Example checks"
globs: "**/test/**, **/tests/**, **/*.expectedoutput, **/expectedoutput, scripts/**"
paths:
  - "**/test/**"
  - "**/tests/**"
  - "**/*.expectedoutput"
  - "**/expectedoutput"
  - "scripts/**"
---

# Example checks

- Each example has a function in `scripts/test.sh` named after its folder, listed in `all` ([EXAMPLES-SUITE]). A new example adds one; a deleted example removes it
- A golden (`*.expectedoutput`, `expectedoutput`) changes only with the program's behaviour; GC and ARC must both print it
- A suite proves something only when every test ran: `run_suite` and `run_doctests` in `scripts/test.sh` pin each exact count. Adding a test raises its count; ❌ lower one to pass
- osprey's canary calls `scripts/test.sh COMPILER [example...]` ([EXAMPLES-CANARY]): keep that interface and the last line `<n> checks, 0 failed`
- CI pins each action to a commit SHA with its version in a comment
