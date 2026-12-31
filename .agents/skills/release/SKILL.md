---
name: release
description: Takes the current branch all the way to a live, tested osprey-examples release — PR, green CI, merge, hostile review, sign-offs, tag, then the full tests on the published release. Use when the user says "release", "ship a release", "get a release live", or "cut a release".
---

# Release 📦

🛑 **RUN ALL 7 STEPS, IN ORDER, WITHOUT STOPPING.** You are done only when step 7 passes. A green PR, a merge, a tag or a live release page is **not** done: start the next step in the same turn. ❌ asking to go on, ❌ skipping a step, ❌ reporting "ready to merge". Anything red is your next fix.

Make these 7 steps your task list and tick each one only with its proof. Interrupted → resume at the first step without proof.

| Step | Do | Proof |
| --- | --- | --- |
| 1. PR | `scripts/osprey-version` behind `gh release view -R Nimblesite/osprey`? → `/bump-osprey` first. Then `/submit-pr`, and keep its lock `captain:osprey-examples` to step 7. Only the captain pushes | Every check green on the last commit, none pending or skipped, in 20 minutes or less ([CI-PHASES]) |
| 2. Sign-offs | Every agent on this repository reviews the diff ([below](#sign-offs-release-sign-off)) | ≥ 2 `PASS` on the PR's last commit |
| 3. Merge | `gh pr merge <pr> --squash --delete-branch`, `git checkout main`, `git pull --ff-only`. ❌ admin override | The merge commit on `main` |
| 4. Review | `/release-review` of that commit against the last tag: every changed file | A verdict and the file list. Regression → branch, fix with a test, **back to step 1** |
| 5. Tag | Sign-offs again, on the merge commit. Bump the last tag (minor: features, patch: fixes), `git tag vX.Y.Z`, `git push origin vX.Y.Z`. Can't push tags → `gh workflow run release.yml --ref main -f tag=vX.Y.Z` ([RELEASE-DISPATCH]) | `release.yml` green, the release live at that commit |
| 6. **Test what was released** | `/verify-release`: download the published archive into an empty folder, with the released compiler and `@osprey/*` packages downloaded fresh, and run the **full** build, tests and coverage there. ❌ your checkout, ❌ "CI already ran it" | The test run's last line, `<n> checks, 0 failed`, and coverage passing. Red → fix, **back to step 1** |
| 7. Close out | Close the issues step 6 showed fixed and clear them from `docs/plans/`; release the lock; broadcast "RELEASE vX.Y.Z live. Pushes open." | No closed issue left in the plans |

## Sign-offs [RELEASE-SIGN-OFF]

- `SIGN-OFF release <name> PASS @ <SHA>` on TMC, after reading the diff for regressions and weakened checks. Always at least 2: too few agents → a pi (`zai/glm-5.4`) reviews too, and you confirm its claims.
- It counts for that SHA only. Silence, an ACK or green CI is not one. Silent for 30 minutes → a pi replaces that agent.
- An open `FAIL` or `BLOCK` stops the merge and the tag, and only its author clears it.
- Whoever signs is responsible for what gets out.

## Report

One line per step with its proof, the release URL, and who signed. A step without proof → say so; the release is not done.
