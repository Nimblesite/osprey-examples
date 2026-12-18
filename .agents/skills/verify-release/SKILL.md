---
name: verify-release
description: After an osprey-examples GitHub release goes live, tests the published release source archive in a clean directory and verifies any fixed issues against the released tag. Use after tagging a release, or when the user says "verify the release".
---

# Verify Release ✅

Issues and releases close only on evidence from the **published** GitHub Release archive, never from a local working tree alone.

## 1. Fetch the published release

```sh
V=$(gh release view --json tagName -q .tagName)
tmp=$(mktemp -d)
curl -fsSL "https://github.com/Nimblesite/osprey-examples/archive/refs/tags/$V.tar.gz" | tar -xz -C "$tmp"
```

Confirm the GitHub Release page exists, points to the exact `main` commit SHA (`gh release view "$V"`), and attaches no build artifacts ([REPO-NO-ARTIFACTS]).

## 2. Verify the released archive standalone

Initialize a clean read-only check directory from the extracted tarball and run `make build`, `scripts/test.sh --run-cached`, and `scripts/coverage.mjs` against the pinned Osprey release in `scripts/osprey-version`. Verify every example builds and passes under GC and ARC and coverage meets `coverage-thresholds.json`.

## 3. Check issues

Review open issues in `Nimblesite/osprey-examples` touched since the previous tag. For any fixed issue, post version-stamped evidence (`$V`, commands, observed output) before closing (`gh issue close <n> --reason completed`). Never close issues via PR keywords.

## 4. Clean up

Remove `$tmp`, confirm zero stray processes, and report: tag verified, commit SHA, release URL, check counts, and issues verified/closed.
