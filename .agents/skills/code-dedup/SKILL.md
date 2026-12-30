---
name: code-dedup
description: "Finds duplicated and dead code with Deslop, merges or deletes the worst clusters, and ratchets .deslop.toml down."
---

# Code dedup 🧹

1. 🔎 Measure first: `make lint` prints the figure CI uses. Find the worst with Deslop's MCP (`duplicates`, `cluster-by-id`, `compare-pair` on the exact ranges, `merge-plan`) ([docs](https://deslop.live/docs/for-ai/)); find with the MCP, measure with `make lint`
2. ⚖️ **You decide what to merge.** Merge copied logic: over 10 shared lines, or 3+ copies. Leave data tables, code that only looks alike, thin wrappers over one helper, the same program written in each flavor, and any merge that needs a new flag to do two jobs. Keep each example's lesson clear and every scenario intact. A wrong merge is worse than a duplicate
3. 🗑️ Delete dead code, unused exports and stale comments immediately, after a grep of the whole repository
4. ⬇️ `max_duplication_percent` in `.deslop.toml` is a ratchet: lower it to the new measured figure. ❌ raising it, ❌ measuring above `main`
5. 🟢 One merge at a time, each followed by `make test ONLY="<example>"`; `make lint` at the end. Report what merged, what stayed and why, and the figure before and after
