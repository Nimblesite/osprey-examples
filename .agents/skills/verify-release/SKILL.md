---
name: verify-release
description: After an osprey-examples release, tests the PUBLISHED source archive in a clean directory, then every open issue the release may have fixed, logs the evidence on each issue, and closes only the ones that pass. Use after a release goes live, or when the user says "verify the release", "close fixed issues", or "check tickets against the release".
---

# Verify Release ✅

Issues close only on evidence from the **published** release archive. A working tree or a local build proves nothing: its evidence is void and the issue stays open.

## 1. Fetch the release

```sh
V=$(gh release view --json tagName -q .tagName)
tmp=$(mktemp -d)
curl -fsSL -o "$tmp/release.tar.gz" "https://github.com/Nimblesite/osprey-examples/archive/refs/tags/$V.tar.gz" && tar -xzf "$tmp/release.tar.gz" -C "$tmp"
```

**Prove what you're testing:** after `git fetch --tags`, `git rev-parse "$V^{commit}"` is the reviewed `main` commit, `gh release view "$V"` shows the page and no attached build output ([REPO-NO-ARTIFACTS]). On a mismatch, 🛑 stop and report.

## 2. Test the archive

🛑 Always run it, in full, however green CI was. An empty `HOME` makes the released compiler, `osprey-pkg` and the `@osprey/*` packages download fresh:

```sh
(cd "$tmp"/osprey-examples-* || exit 1
unset OSPREY COMPILER
mkdir "$tmp/home"
export HOME="$tmp/home"
make build && make _test_cached && make _coverage_check && echo RELEASE TESTS PASSED)
```

No `RELEASE TESTS PASSED` line → it failed. Every example passes under GC and ARC, the last line of the tests says `0 failed`, and coverage meets `coverage-thresholds.json`.

## 3. Collect candidates

Open issues touched since the previous tag: those referenced in PRs or commits between the two tags (`git log <prev>..$V`, `gh pr list --state merged --search "merged:>=<prev-date>"`), plus any open issue whose area the diff touched. Skip nothing because it looks unrelated.

## 4. Test each issue against the release

- Reproduce with the issue's own steps and acceptance criteria, exactly, in the extracted archive.
- Run the pinning test named in the fix PR, and confirm it exists on the tag (`git show $V:<path>`). No pinning test means the fix isn't verified: write one, land it through `/release`, and leave the issue open.
- Repeat with permutations: the original input plus variants (other inputs, edge sizes, platforms) where the issue allows.

## 5. Log evidence on the issue (always, pass or fail)

`gh issue comment <n> --body-file <file>`, holding:
- **Version tested:** the tag, its commit, the compiler version and the OS
- **Steps and inputs:** the exact commands and what they ran on
- **Observed:** the actual output, not "works"
- **Verdict:** ✅ fixed in X.Y.Z / 🔴 still reproduces in X.Y.Z

## 6. Close or keep

- ✅ Close only when every step passed on the release: `gh issue close <n> --reason completed`.
- 🔴 Keep it open, add the `regression` label (`gh label create regression` if missing) if it was said to be fixed, and feed it into the next `/release` loop.
- ❌ Closing via PR keywords, without a version-stamped evidence comment, or on a local build's result.
- 🧹 **Then clear the plans:** delete each `- [x]` item this release verified from `docs/plans/`, and a plan whose last item went. An item that failed here is unticked, not deleted.

Pi agents may run repros; their evidence counts only after you rerun it yourself on the archive.

Remove `$tmp`, then report: tag, commit, release URL, check counts, issues closed, issues still open with the reason.
