#!/usr/bin/env bash
# The deslop duplication gate scripts/lint.sh runs, at the release it pins, SHA-256 verified, into <dir>.
# Pinned to v0.52.3 until https://github.com/Nimblesite/Deslop/issues/723 fixes doc-comment line accounting in v0.53.2.
# Caches the verified archive in ~/.cache/osprey-examples/deslop so CI and local runs reuse it.
# Usage: scripts/install-deslop.sh <dir>
set -euo pipefail
version=0.52.3
dest=${1:?usage: install-deslop.sh <dir>}
case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) target=linux-x64; sha=e272b53bcc3843c627fd25b91791c1b9fae0cc0288f7ec0c1848be96c3a50a46 ;;
    Linux-aarch64) target=linux-arm64; sha=5ffbae1f7724f4908f3b430818b395efd01c914e17b1dd0494fb31fea5cd24c5 ;;
    Darwin-arm64) target=macos-arm64; sha=054299d9d3397363ce7e6517f9be940eae324f005c007b7cbbb69425ebf06a4a ;;
    Darwin-x86_64) target=macos-x64; sha=d021338dcf52bb5eaee314d7b1098ccd1a8e61b2fbc3959e676792d4d3d34201 ;;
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
