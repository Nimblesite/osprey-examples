---
name: bump-osprey
description: "Moves this repository to a newer released Osprey compiler or package and fixes what changed. Use when the user says 'bump osprey' or a new Osprey release is out."
---

# Bump Osprey ⬆️

1. 🏷️ Read the release notes: `gh release view --repo Nimblesite/osprey`
2. 📌 Set `scripts/osprey-version` and its `.sha256` digests from the release; the same for `scripts/osprey-pkg-version` from osprey-packages; `osprey-pkg update` in `scripts/packages` relocks the `@osprey/*` packages
3. 🧪 `rm -rf target/osprey` (the old tag's `ast.td`), then `make ci`. The AST map now reads the new tag's `ast.td`: file every new node in `concepts.txt`
4. 🔧 A new failure → fix the example, or file the compiler bug on osprey and stay on the old version
5. 📋 Report versions, fixes and new issues
