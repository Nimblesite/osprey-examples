#!/usr/bin/env bash
# The deslop duplication gate scripts/lint.sh runs, at the release it pins, SHA-256 verified, into <dir>.
# Keep it at Deslop's latest release, the one the editor runs: an older one measured 2.7% where the editor showed 3.8%.
# Caches the verified archive in ~/.cache/osprey-examples/deslop so CI and local runs reuse it.
# Usage: scripts/install-deslop.sh <dir>
#        scripts/install-deslop.sh --check-latest   fails when a newer release than the pinned one is out
set -euo pipefail
version=0.54.0
dest=${1:?usage: install-deslop.sh <dir> | --check-latest}
if [ "$dest" = --check-latest ]; then
    latest=$(curl -sSfLI --retry 3 -o /dev/null -w '%{url_effective}' https://github.com/Nimblesite/Deslop/releases/latest)
    [ "${latest##*/}" = "v$version" ] || { echo "install-deslop: CI measures with Deslop v$version but ${latest##*/} is out: move version and the four SHA-256 sums to it" >&2; exit 1; }
    exit 0
fi
case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) target=linux-x64; sha=c12425bcd9d694af846f93e13867ffe28fcf8af4d03f556a1da542fc86d2d22d ;;
    Linux-aarch64) target=linux-arm64; sha=9192139cb0a117f2b1a5d45cb1d9cec78f8426eebf41f4d7b8848e30ff6f48b2 ;;
    Darwin-arm64) target=macos-arm64; sha=1b792ec958e1f7795d33f69dfb0bc0cad9e387051e97af02f6f6d6cd44882050 ;;
    Darwin-x86_64) target=macos-x64; sha=e96064de2fda73e132b98776a4f7c19fbcde354e60cf7b714ba9749ed2d252b3 ;;
    *) echo "install-deslop: no deslop release for $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac
asset="deslop-$version-$target.tar.gz"
url="https://github.com/Nimblesite/Deslop/releases/download/v$version/$asset"
cache="$HOME/.cache/osprey-examples/deslop"
archive="$cache/$asset"
mkdir -p "$cache"
verify() {
    if command -v sha256sum >/dev/null 2>&1; then
        echo "$sha  $1" | sha256sum -c - >/dev/null 2>&1
    else
        echo "$sha  $1" | shasum -a 256 -c - >/dev/null 2>&1
    fi
}
if ! verify "$archive"; then
    curl -sSfL --retry 3 -o "$archive.part" "$url"
    verify "$archive.part" || { rm -f "$archive.part"; echo "install-deslop: SHA-256 mismatch for $asset" >&2; exit 1; }
    mv "$archive.part" "$archive"
fi
tmp=$(mktemp -d)
trap 'rm -rf "${tmp:?}"' EXIT
tar -xzf "$archive" -C "$tmp"
mkdir -p "$dest"
install -m 0755 "$(find "$tmp" -type f -name deslop | head -n 1)" "$dest/deslop"
"$dest/deslop" --version
