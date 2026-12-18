#!/usr/bin/env bash
# The deslop duplication gate scripts/lint.sh runs, at the release it pins, SHA-256 verified, into <dir>.
# Usage: scripts/install-deslop.sh <dir>
set -euo pipefail
version=0.41.0
dest=${1:?usage: install-deslop.sh <dir>}
case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) target=linux-x64 ;;
    Linux-aarch64) target=linux-arm64 ;;
    Darwin-arm64) target=macos-arm64 ;;
    Darwin-x86_64) target=macos-x64 ;;
    *) echo "install-deslop: no deslop release for $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac
asset="deslop-$version-$target.tar.gz"
url="https://github.com/Nimblesite/Deslop/releases/download/v$version/$asset"
tmp=$(mktemp -d)
trap 'rm -rf "${tmp:?}"' EXIT
curl -sSfL --retry 3 -o "$tmp/$asset" "$url"
curl -sSfL --retry 3 -o "$tmp/$asset.sha256" "$url.sha256"
(cd "$tmp" && echo "$(awk '{print $1}' "$asset.sha256")  $asset" | shasum -a 256 -c - >/dev/null)
tar -xzf "$tmp/$asset" -C "$tmp"
mkdir -p "$dest"
install -m 0755 "$(find "$tmp" -type f -name deslop | head -n 1)" "$dest/deslop"
"$dest/deslop" --version
