#!/usr/bin/env bash
# Lays the registry packages scripts/packages/osprey.lock pins (@osprey/express and @osprey/json) in
# src/osprey/packages, where the examples' source roots name them, as they did inside osprey. Both are gitignored.
# The released osprey-pkg fetches them and verifies each digest against the lock [REPO-SPLIT-DISTRIBUTION].
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
dest=$here/src/osprey/packages
lock=$here/scripts/packages/osprey.lock
stamp=$(cksum < "$lock")
[ "$(cat "$dest/.lock" 2>/dev/null)" = "$stamp" ] && exit 0
store=$here/target/packages
mkdir -p "$store" "$dest"
cp "$here/scripts/packages/osprey.toml" "$lock" "$store/"
pkg=$("$here/scripts/osprey-pkg.sh")
(cd "$store" && { "$pkg" fetch || "$pkg" fetch; } && "$pkg" verify --offline) >&2
# Each pinned release reads `"digest":"sha256:<hex>","epoch":..,"ordinal":..,"package":{"name":"<name>"`.
grep -oE '"digest":"sha256:[0-9a-f]+","epoch":[0-9]+,"ordinal":[0-9]+,"package":\{"name":"[a-z0-9_-]+"' "$lock" |
    sed -E 's/.*sha256:([0-9a-f]+).*"name":"([a-z0-9_-]+)"/\2 \1/' | while read -r name digest; do
    rm -rf "${dest:?}/${name//-/_}"
    cp -R "$store/.osprey/packages/@osprey/$name/$digest" "$dest/${name//-/_}"
done
echo "$stamp" > "$dest/.lock"
