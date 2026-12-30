#!/usr/bin/env bash
# [EXAMPLES-SOURCES] Every Osprey source git does not ignore is checked where it stands, with every warning an error:
# in the project of the nearest osprey.toml above it, which has to compile it, or on its own when there is none. A file
# that only compiles because some other project pulls it in fails here.
# Usage: OSPREY=compiler scripts/check-sources.sh    (CHECK_SOURCES_ROOT overrides the repository)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "${CHECK_SOURCES_ROOT:-$here/..}"
export OSPREY=${OSPREY:-$("$here/osprey-compiler.sh")}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export work
tracked() { git ls-files -co --exclude-standard -- "$@" | while IFS= read -r file; do [ ! -f "$file" ] || echo "$file"; done; }

# The project a source belongs to: the nearest folder above it with an osprey.toml, or nothing.
owner() {
  local dir=$1
  while [ "$dir" != . ]; do
    dir=$(dirname "$dir")
    [ ! -f "$dir/osprey.toml" ] || { echo "$dir"; return; }
  done
}

# One project or lone file: its errors, and for a project the sources it compiled, land in $work.
check_one() {
  local target=$1 key log
  key=$(printf '%s' "$target" | tr '/' '~')
  if ! log=$("$OSPREY" "$target" --check --analyse --warnings-as-errors --quiet 2>&1); then
    printf '%s does not compile:\n%s\n' "$target" "$log" > "$work/$key.fail"
  elif [ -d "$target" ]; then
    "$OSPREY" "$target" --source-graph 2>/dev/null | grep -oE '"source":"[^"]+"' | cut -d'"' -f4 | LC_ALL=C sort -u > "$work/$key.sources" || true
  fi
}
export -f check_one

# scripts/packages/osprey.toml only names the registry packages to fetch: it has no source.
tracked '*osprey.toml' | grep -vxF scripts/packages/osprey.toml > "$work/manifests" || true
tracked '*.osp' '*.ospml' '*.py' '*.ts' > "$work/files"
[ -s "$work/files" ] || { echo "check-sources: found no Osprey source"; exit 1; }
while IFS= read -r manifest; do
  grep -qxF 'redundant-annotation = "deny"' "$manifest" || echo "$manifest must deny redundant-annotation" >> "$work/rules.fail"
  dirname "$manifest" >> "$work/targets"
done < "$work/manifests"
while IFS= read -r file; do
  project=$(owner "$file")
  if [ -n "$project" ]; then echo "$project|$file" >> "$work/owned"; else echo "$file" >> "$work/targets"; fi
done < "$work/files"
tr '\n' '\0' < "$work/targets" | xargs -0 -n 1 -P 4 bash -c 'check_one "$1"' _

root=$(pwd -P)
[ ! -f "$work/owned" ] || while IFS='|' read -r project file; do
  sources=$work/$(printf '%s' "$project" | tr '/' '~').sources
  [ ! -f "$sources" ] || grep -qxF -- "$root/$file" "$sources" || echo "$file is never compiled by its project, $project/osprey.toml" >> "$work/orphans.fail"
done < "$work/owned"

if ls "$work"/*.fail >/dev/null 2>&1; then
  echo "check-sources: FAILED [EXAMPLES-SOURCES]"
  cat "$work"/*.fail
  exit 1
fi
echo "check-sources: $(wc -l < "$work/files" | tr -d ' ') sources and $(wc -l < "$work/manifests" | tr -d ' ') projects checked, 0 failed"
