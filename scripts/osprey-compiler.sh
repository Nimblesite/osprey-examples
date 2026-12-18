#!/usr/bin/env bash
# The released Osprey compiler at scripts/osprey-version [REPO-SPLIT]: its release tarball from
# github.com/Nimblesite/osprey, checked against scripts/osprey-version.sha256 before it is unpacked, into
# ~/.cache/osprey-examples/osprey/<version>. Nothing is built from source. Prints the binary's path.
# Usage: [OSPREY_TAG=vX.Y.Z] scripts/osprey-compiler.sh [cache]. OSPREY_TAG names another release with a pinned SHA-256.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
tag=${OSPREY_TAG:-$(tr -d '[:space:]' < "$here/scripts/osprey-version")}
version=${tag#v}
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) platform=darwin-arm64 ;;
    Linux-x86_64) platform=linux-x64 ;;
    *) echo "no released Osprey compiler for $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac
cache=${1:-$HOME/.cache/osprey-examples/osprey}
archive=osprey-$version-$platform.tar.gz
bin=$cache/$version/osprey-$version-$platform/osprey
if [ ! -x "$bin" ]; then
    want=$(awk -v f="$archive" '$2 == f { print $1 }' "$here/scripts/osprey-version.sha256")
    [ -n "$want" ] || { echo "$archive has no SHA-256 in scripts/osprey-version.sha256" >&2; exit 1; }
    fetch=$(mktemp -d)
    trap 'rm -rf "$fetch"' EXIT
    curl -fsSL -o "$fetch/$archive" "https://github.com/Nimblesite/osprey/releases/download/$tag/$archive"
    if command -v sha256sum >/dev/null; then sum=(sha256sum); else sum=(shasum -a 256); fi
    got=$("${sum[@]}" "$fetch/$archive" | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "$archive SHA-256 is $got, not the pinned $want" >&2; exit 1; }
    mkdir -p "$cache/$version.part"
    tar -xzf "$fetch/$archive" -C "$cache/$version.part"
    rm -rf "${cache:?}/${version:?}"
    mv "$cache/$version.part" "$cache/$version"
fi
[ "$("$bin" --version | sed -n 1p)" = "osprey $version" ] || { echo "$bin is not osprey $version" >&2; exit 1; }
echo "$bin"
