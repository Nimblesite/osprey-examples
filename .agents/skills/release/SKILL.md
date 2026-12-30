---
name: release
description: Drives the current branch to a live osprey-examples release — one captain, PR, local CI racing remote CI, root-cause fixes, squash merge, adversarial release review — looping until the review finds no regressions, then tags and verifies the published release. Use when the user says "release", "ship a release", "get a release live", or "cut a release".
---

🚨 **[INVARIANT: WHAT MAKES A PROOF REAL](https://github.com/Nimblesite/osprey/blob/main/docs/specs/tooling/ProofGuard.md#-invariant-what-makes-a-proof-real-)** 🚨

# Release 📦

```
/submit-pr (captain, FREEZE, push, PR, race CI to green) → squash merge
   → /release-review → regressions? → fix → back to /submit-pr
                     → clean?       → tag → /verify-release
```

🛑 **Don't stop until the release is live and verified.** Red CI, a failed review or a broken release workflow is the next fix.

🛑 **ILLEGAL release:** one shipping a known regression, or whose `/release-review` against the previous tag was skipped, partial, or run on any commit but the one tagged. Also illegal: tagging past a reviewer's open `FAIL`/`BLOCK` or an unfinished assigned review. Only the agent that raised a `BLOCK` clears it, on TMC; the captain ❌ self-clears, and a silent reviewer is pinged and replaced, never skipped.

🛑 **NO RELEASE WITHOUT OFFICIAL SIGN-OFFS ([RELEASE-SIGN-OFF]).** No merge and no tag until **every agent currently working on this repository on TMC** has officially signed off. **Always at least 2 sign-offs:** with fewer than 2 agents, at least one pi (`zai/glm-5.4`) must review and sign off as well.
- A sign-off is `SIGN-OFF release <name> PASS @ <SHA>` on TMC, after that agent's own review of the diff, including any UI it changes. The captain relays a pi's verdict word for word.
- **All agents are the gate.** Whoever signs off is officially RESPONSIBLE, together with the author and the captain, for every regression and every weakened verification in that SHA: deleted, skipped or loosened tests, dropped assertions, lowered thresholds, lost proofs, a source no check compiles ([EXAMPLES-SOURCES]). So check for both before signing; the sign-off says you did.
- One that gets out: every signer helps find it, pin it with a test and fix it before any other work, and the release report names who signed.
- It counts only for that SHA: a new commit needs every sign-off again. `FAIL`, silence, an ACK or green CI is not a sign-off.
- Every review finding ends in a fix SHA or a stated reason, never ignored. The captain lists the sign-offs in the release report.
- A silent agent is pinged after 15 minutes; after 15 more it is marked `absent` and a pi reviews and signs off in its place.

## 🛑 Hard rules (broken → fix it at once, keep going, list it in the report)

1. **ONE captain:** whoever holds the TMC lock `captain:osprey-examples` (`/submit-pr` step 0). ❌ claiming captain by message.
2. **ONLY the captain pushes, and FREEZE** holds until the tag is live, not just until the PR is green.
3. **[CI-PHASES] first** ([CI rule](../../rules/ci.md)): a broken phase or a run over 20 minutes is fixed before anything else.
4. **[TMC-SYNC](../../../AGENTS.md):** read TMC every 5 minutes in a loop; joining mid-way → read the captain's plan, claim an `open:` job, start now; report each step to the captain, move only on its `GO`.

## 1. `/submit-pr`

Captaincy, freeze, push, PR and local CI racing remote CI to green. The captain keeps `captain:osprey-examples` through step 5.

## 2. Squash merge on green

Only with every sign-off on the PR's last commit ([RELEASE-SIGN-OFF]): `gh pr merge <pr> --squash --delete-branch`, then `git checkout main && git pull --ff-only`. ❌ red, pending or skipped checks; ❌ admin overrides.

## 3. `/release-review`

Hostile review of `main` HEAD against the last tag. Split the files across agents; the captain reviews the riskiest itself. Each confirmed regression blocks the tag.

## 4. Loop or tag

- **Regressions:** branch off `main`, fix each with a pinning test, back to step 1.
- **Clean on the exact HEAD, with every sign-off ([RELEASE-SIGN-OFF]) on it:** bump from `gh release view --json tagName -q .tagName` (minor for features, patch for fixes), `git tag vX.Y.Z && git push origin vX.Y.Z`. Where tags can't be pushed, such as a cloud session, start the same workflow instead; it makes the tag after its checks ([RELEASE-DISPATCH]): `gh api -X POST repos/Nimblesite/osprey-examples/actions/workflows/release.yml/dispatches -f ref=main -f 'inputs[tag]=vX.Y.Z'`, while `main` is still the signed-off commit. Watch `release.yml`; fix reds at the root as in `/submit-pr`.
- 📦 **The one channel is the GitHub Release:** the tagged source and its notes, no attached build output ([REPO-NO-ARTIFACTS]). Not live → the release failed.

## 5. Unlock

Release live → release `captain:osprey-examples`; broadcast "RELEASE[<branch>] vX.Y.Z live. Pushes open, branch off main."

## 6. `/verify-release`, then clear the plans

🛑 **The release is not done while a plan still lists a closed issue.** After `/verify-release` closes the fixed issues:

```sh
grep -rhoE 'Nimblesite/osprey(-examples)?/issues/[0-9]+' docs/plans | sort -u | while IFS= read -r ref; do
  state=$(gh issue view "https://github.com/$ref" --json state -q .state) || state=UNREADABLE
  [ "$state" = OPEN ] || echo "$state $ref"
done
```

It must print nothing. For each issue it prints: do the work a closed blocker was holding up, or reword the item to what is still left without it; delete its verified `- [x]` items, and delete a plan whose last item went with its row in [the plan index](../../../docs/plans/README.md). Commit, send the captain the SHA, rerun until empty.

## Rules

- One branch, one worktree. Commit every step; only the captain pushes. ❌ kill VS Code processes.
- Pi: ALWAYS `zai/glm-5.4`. You launched it, you own its output: review every line and fix whatever it breaks.
- Report: captain, sign-offs (name, SHA), PR, pushes (count, why), merge commit, review verdict, tag, release URL, issues verified, the step 6 check printing nothing.
