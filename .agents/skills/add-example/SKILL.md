---
name: add-example
description: "Adds a new Osprey example with its README and checks, or judges whether a proposed one belongs here. Use when the user says 'add an example', 'new example' or 'showcase'."
---

# Add an example ✨

1. 🏆 Name the one lesson it teaches or the thing no other example shows. Can't? It does not belong here
2. 📁 `src/osprey/examples/<name>/` with an `osprey.toml` or a single program, and a README that opens with the lesson and how to run it
3. 🧪 Add a `<name>` function to `scripts/test.sh` and list it in `all`: builds with warnings as errors under GC and ARC, plus goldens or an `osprey test` suite for what it prints
4. 🔗 Add its row to the root README table and `docs/specs/examples.md`
5. 🐤 osprey's canary runs every example: tell osprey's agents on TMC so they expect it
