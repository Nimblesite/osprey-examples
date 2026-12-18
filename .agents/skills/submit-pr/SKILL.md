---
name: submit-pr
description: "Opens or updates the pull request for the current branch after make ci is green, with a diff-sourced description, then watches CI to green."
---

# Submit a PR 🚀

1. 🚦 Run `make ci` locally first. ❌ open a PR with red checks or from `main`
2. 🏷️ Hold the TMC lock `branch:<name>` before pushing
3. 📝 Source the PR body from `git diff origin/main...HEAD` into `.github/pull_request_template.md`: one-sentence TL;DR, Details, and named tests/assertions. Cite spec IDs; ❌ closing keywords (`fixes #n`)
4. 🚀 Push and open/update the PR (`gh pr create` / `gh pr edit`)
5. 👀 Watch every check to green (`gh pr checks --watch`). Red → read logs (`gh run view <id> --log-failed`), fix the cause, never rerun flakes or weaken gates
