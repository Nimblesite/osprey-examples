---
name: update-docs
description: Brings the Osprey examples's user docs (README and package READMEs, plus its pages on ospreylang.dev) in line with the code and the messaging brief. Fixes wrong and stale facts first, runs every documented step, cuts fluff, and structures each page concept → examples → screenshots. Use when the user says "update docs" or "fix the docs", after a feature lands, and from /submit-pr before every push.
---
# Update Docs 📝

🎯 Accuracy first: wrong docs are bugs. Fluff second, style last. 📣 Read [Osprey's messaging brief](https://github.com/Nimblesite/osprey/blob/main/docs/messaging/osprey.md) (this repo has none of its own) first; every word follows it.

**Scope:** the branch's diff (`git diff origin/main...HEAD --stat`): each changed behaviour needs its page. Standalone: everything since the docs last changed. **Mostly** the user docs (no website of its own): `README.md` and each example's README, plus [ospreylang.dev's apps page](https://www.ospreylang.dev/docs/apps/) (owned by osprey: send fixes to its agent on TMC); then `docs/specs/`, `docs/plans/`.

1. 🔎 **Facts** from the code, never memory:
- **What each example does:** its source and its tests, never memory
- **Commands:** `make help`; the compiler version in the pin
   Wrong → fix. Removed → delete. Not shipped → `🚧 not released yet` or remove
2. ✅ **Run every step** exactly as written: every example's run command and journey works on the pinned released compiler. A failing step is a doc bug or a `/fix-bug`
3. 🧱 **Each page:** the concept in 1–3 sentences, then real examples with real output, then screenshots or video where there is UI (descriptive `alt`), then rules
4. ✂️ **Cut** filler ("seamlessly", "robust", "powerful", "leverage", "simply", "comprehensive"), hedges and repetition. Numbers over adjectives
5. 🌐 **Light audit** of changed pages: title and meta description, links, headings, `alt` text. `make lint` passes
6. 📋 Commit with explicit paths; report facts fixed, steps run, pages changed
