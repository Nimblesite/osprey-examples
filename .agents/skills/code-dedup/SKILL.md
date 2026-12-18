---
name: code-dedup
description: "Finds duplicated and dead code with Deslop, merges or deletes the worst clusters, and ratchets .deslop.toml down."
---

# Code dedup 🧹

1. 🔎 Run Deslop (`make lint` or Deslop MCP `find-similar`, `top-offenders`, `cluster-by-id`) ([docs](https://deslop.live/docs/for-ai/))
2. ⚖️ Merge real duplication; keep each example's lesson clear and every scenario intact
3. 🗑️ Delete dead code, unused exports and stale comments immediately
4. ⬇️ Lower `max_duplication_percent` in `.deslop.toml` to the new measured figure
5. 🟢 Re-run `make ci` to prove every check stays green
