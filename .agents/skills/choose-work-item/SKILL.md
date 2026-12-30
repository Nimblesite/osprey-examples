---
name: choose-work-item
description: Picks and claims the next osprey-examples work item from docs/plans and GitHub issues. `easy` takes low-hanging fruit (nearly finished plans, small community issues, docs); `hard` takes the highest-impact work others wait on. Use when the user says "choose work item", "what next", "pick an issue", "next task", or from the factory skill.
argument-hint: "easy | hard"
---

🚨 **[INVARIANT: WHAT MAKES A PROOF REAL](https://github.com/Nimblesite/osprey/blob/main/docs/specs/tooling/ProofGuard.md#-invariant-what-makes-a-proof-real-)** 🚨

# Choose work item

`/choose-work-item easy` or `/choose-work-item hard`; default `hard`.

🛑 **Choose, don't ask.** Pick one item, claim it, report it in one line. ❌ shortlists for the user.

## 0. One branch first

🛑 **All work goes on a SINGLE feature branch, merged before you choose.** Skip only if a factory run did this already this session.

1. **Find loose work:** `git status --short`, `git stash list`, `git branch --no-merged HEAD`, `git branch -r --no-merged HEAD`, `gh pr list --author @me`.
2. **Pick the branch:** the current feature branch; on `main`, `git switch -c <topic>`.
3. **Merge it all in:** commit uncommitted files (explicit paths; another agent's files only after its TMC owner commits them or ignores a 10-minute deadline), pop and commit each stash, `git merge` each unmerged branch keeping both sides' intent; build after each merge.
4. **Push and prune:** the captain pushes, then delete every branch now merged into it, local and remote, and close superseded PRs with a comment naming the branch that carries them. ❌ deleting `dependabot-upgrades`: Dependabot targets it.

## 1. Gather candidates

🗺️ Read [`docs/plans/README.md`](../../../docs/plans/README.md) and its plans first, then:

```sh
gh issue list --repo Nimblesite/osprey-examples --state open --limit 200 \
  --json number,title,labels,author,createdAt,comments,reactionGroups,body
grep -c '^\s*- \[ \]' docs/plans/*.md    # open items per plan
```

Drop anything another agent has locked or named on Too Many Cooks (`status`).

Candidates also come from [AGENTS.md](../../../AGENTS.md)'s promises: an example that teaches nothing or has no check, dead or duplicate code, lax lints, doc drift, slow CI, avoidable spend, coverage gaps, a newer released Osprey (`/bump-osprey`).

## 2. Filters (both modes)

- **Safety first:** an ARC-only failure, an open memory-safety or security issue, or a `showstopper`/`critical` label beats everything.
- ❌ items that need another repository (osprey, Osprey Native, osprey-packages) to change first: message its agent instead. Check whether the blocker has closed and shipped before you skip one.
- ❌ items already fixed: reproduce on `main` HEAD first. Fixed but open → comment the evidence, leave it for `/verify-release`.

## 3. Score

**`easy`**, highest first: plans with three or fewer small items left; community issues (author not `MelbourneDeveloper` or a bot) with a clear repro and a local fix under ~200 lines; wrong or stale docs and specs (`/spec-check`); one-file bugs. Tie-break: oldest community issue, then most 👍.

**`hard`**, highest first: blockers other issues, plans, agents or users wait on (count `gh search issues "#<n>" --repo Nimblesite/osprey-examples`, "blocked by" lines, TMC requests); anything that keeps osprey's canary red ([EXAMPLES-CANARY]); an example CI does not check end to end ([EXAMPLES-SUITE]); work that touches every example. Tie-break: most items unblocked, then most 👍 and comments.

## 4. Claim

- Issue: `gh issue edit <n> --add-assignee @me` and comment "Working on this."
- Plan item: append `(in progress)` and commit.
- TMC: `lock` the files you expect to touch and message this repository's agents: "Taking <item>."

## 5. Report and start

One line: the item, the mode, why it won. Bugs go through `/fix-bug`; the rest straight to work. Mid-item, run only its own test or repro; when done, run the touched example once (`make test ONLY="<example>"`). ❌ `make ci` or a whole `make test` mid-item: they run in `/submit-pr`, alongside CI. Done = tested and committed: ✅ tick the plan item `- [x]` with the SHA of the work (add the item first if there was none) and comment the SHA on the issue. ❌ closing issues or deleting ticked items: only `/verify-release` does.
