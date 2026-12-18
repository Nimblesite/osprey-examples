#!/usr/bin/env bash
# [CI-LINT] Every check but the tests; any finding fails. Tools run at pinned versions through uvx, so a laptop and CI
# agree. Every example builds and runs in scripts/test.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
tool() { uvx --quiet --from "$1" "${@:2}"; }
tracked() { git ls-files -co --exclude-standard -- "$@"; }
# Arrays by a loop, not mapfile: macOS ships bash 3.2.
shell=()
while IFS= read -r file; do shell+=("$file"); done < <(tracked '*.sh')

echo "==> Python and TypeScript sources use Osprey flavors [REPO-OSPREY-FLAVORS]"
while IFS= read -r file; do
  case "$file" in
    *.d.ts|*.pyi|*.pyw|*.tsx|*.mts|*.cts) echo "$file must use an Osprey source extension"; exit 1 ;;
    *.py) marker='# osprey: flavor=python' ;;
    *.ts) marker='// osprey: flavor=typescript' ;;
  esac
  grep -qxF "$marker" "$file" || { echo "$file must use an Osprey flavor"; exit 1; }
done < <(tracked '*.py' '*.pyi' '*.pyw' '*.ts' '*.tsx' '*.mts' '*.cts')

echo "==> No build output or registry copies in git [REPO-NO-ARTIFACTS]"
bad=$(git ls-files -ci --exclude-standard; tracked '*.wasm' '*.o' '*.a' '*.so' '*.dylib' '*.dll' '*.exe' '*.ll' '*.zip' '*.gz')
[ -z "$bad" ] || { echo "$bad"; exit 1; }
raw=$(git lfs fsck --pointers 2>&1) || { echo "$raw"; exit 1; }

echo "==> One copy of each skill and rule: .claude links to .agents"
for skill in .agents/skills/*/; do
  name=$(basename "$skill")
  [ -f ".claude/skills/$name/SKILL.md" ] && [ -L ".claude/skills/$name" ] || { echo ".claude/skills/$name must link to ../../.agents/skills/$name"; exit 1; }
done
[ -L .claude/rules ] || { echo ".claude/rules must link to ../.agents/rules"; exit 1; }

echo "==> Every example has a check and a README [EXAMPLES-SUITE]"
for dir in src/osprey/examples/*/; do
  name=$(basename "$dir")
  grep -qE "^${name}\(\) \{" scripts/test.sh || { echo "$name has no check in scripts/test.sh"; exit 1; }
  [ -n "$(tracked "$dir"'README.md' "$dir"'*/README.md')" ] || { echo "$name has no README"; exit 1; }
done
node scripts/check-links.mjs

echo "==> Shell and workflows"
tool shellcheck-py==0.12.0.1 shellcheck "${shell[@]}"
tool actionlint-py==1.7.12.24 actionlint
unpinned=$(grep -rnE 'uses: [^./]' .github | grep -vE '@[0-9a-f]{40} # ' || true)
[ -z "$unpinned" ] || { echo "pin each action to a commit SHA with its version in a comment:"; echo "$unpinned"; exit 1; }

echo "==> Duplication (.deslop.toml)"
[ "$(target/bin/deslop --version 2>/dev/null)" = "deslop $(sed -n 's/^version=//p' scripts/install-deslop.sh)" ] || scripts/install-deslop.sh target/bin
target/bin/deslop . --nohtml --nojson --output target/deslop-report --log-to-console --log-level error --no-color
