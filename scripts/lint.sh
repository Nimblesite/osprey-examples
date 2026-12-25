#!/usr/bin/env bash
# [CI-LINT] Every static check in Phase 1, fastest first (Deslop before slow checks); any finding fails.
# Tools run at pinned versions through uvx or hardcoded SHA-256 archives so a laptop and CI agree.
set -euo pipefail
cd "$(dirname "$0")/.."
tool() { uvx --quiet --from "$1" "${@:2}"; }
tracked() { git ls-files -co --exclude-standard -- "$@"; }
osprey=${OSPREY:-$(scripts/osprey-compiler.sh)}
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

echo "==> No build output, registry copies or git hooks [REPO-NO-ARTIFACTS]"
bad=$(git ls-files -ci --exclude-standard; tracked '*.wasm' '*.o' '*.a' '*.so' '*.dylib' '*.dll' '*.exe' '*.ll' '*.zip' '*.gz')
[ -z "$bad" ] || { echo "$bad"; exit 1; }
raw=$(git -c core.hooksPath=/dev/null lfs fsck --pointers 2>&1) || { echo "$raw"; exit 1; }
hooks=$(find .git/hooks -maxdepth 1 -type f ! -name '*.sample' 2>/dev/null || true)
[ -z "$hooks" ] || { echo "git hooks are forbidden:"; echo "$hooks"; exit 1; }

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
  grep -qE "^all=\((.* )?${name}( .*)?\)$" scripts/test.sh || { echo "$name is not listed in all=() in scripts/test.sh"; exit 1; }
  [ -n "$(tracked "$dir"'README.md' "$dir"'*/README.md')" ] || { echo "$name has no README"; exit 1; }
done
node scripts/check-links.mjs

echo "==> No untied proof, unbacked claim or hollow assertion [PROOF-GUARD]"
scripts/proof-guard.sh
scripts/hollow-assertions.sh
scripts/proof-guard.test.sh
scripts/hollow-assertions.test.sh

echo "==> Duplication (.deslop.toml) [REPO-DUPLICATION]"
[ "$(target/bin/deslop --version 2>/dev/null)" = "deslop $(sed -n 's/^version=//p' scripts/install-deslop.sh)" ] || scripts/install-deslop.sh target/bin
target/bin/deslop . --nohtml --nojson --output target/deslop-report --log-to-console --log-level error --no-color

echo "==> Osprey project lints (--analyse --warnings-as-errors, redundant-annotation = deny)"
while IFS= read -r manifest; do
  grep -qxF 'redundant-annotation = "deny"' "$manifest" || { echo "$manifest must deny redundant-annotation"; exit 1; }
  "$osprey" "$(dirname "$manifest")" --check --analyse --warnings-as-errors --quiet
done < <(tracked 'src/osprey/examples/**/osprey.toml')

echo "==> Shell and workflows"
tool shellcheck-py==0.12.0.1 shellcheck "${shell[@]}"
tool actionlint-py==1.7.12.24 actionlint
unpinned=$(grep -rnE 'uses: [^./]' .github | grep -vE '@[0-9a-f]{40} # ' || true)
[ -z "$unpinned" ] || { echo "pin each action to a commit SHA with its version in a comment:"; echo "$unpinned"; exit 1; }

echo "==> Three-phase CI shape, config JSON and coverage ratchet contracts [CI-PHASES] [COVERAGE-RATCHET]"
OSPREY="$osprey" node --test scripts/test-gates.mjs

echo "==> Rust AST generator clippy"
if command -v cargo >/dev/null 2>&1; then
  CARGO_TARGET_DIR="$PWD/target/cargo-lint" cargo clippy --locked --manifest-path src/osprey/examples/ast_map/rust/Cargo.toml --all-targets -- -D warnings
fi
