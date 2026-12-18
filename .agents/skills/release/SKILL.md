---
name: release
description: "Tags a GitHub release of osprey-examples. Use when the user says 'release' or 'ship'."
---

# Release 📦

1. ✅ `main` is green on the commit. Review the diff since the last tag: no dropped check or golden
2. 🏷️ Tag `vX.Y.Z` there and push the tag; `release.yml` creates the release with generated notes
