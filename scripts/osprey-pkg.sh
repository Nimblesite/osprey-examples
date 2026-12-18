#!/usr/bin/env bash
# The released Osprey package manager client at scripts/osprey-pkg-version [REPO-SPLIT-DISTRIBUTION]: its release
# tarball from github.com/Nimblesite/osprey-packages, checked against scripts/osprey-pkg-version.sha256 before it is
# unpacked, into ~/.cache/osprey-examples/osprey-pkg/<version>. Prints the binary's path.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
tag=$(tr -d '[:space:]' < "$here/scripts/osprey-pkg-version")
# Windows (Git Bash, MSYS2, Cygwin) gets the release's zip and its osprey-pkg.exe.
binary=osprey-pkg
packed=tar.gz
runnable=(-perm -u+x)
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) platform=darwin-arm64 ;;
    Linux-x86_64) platform=linux-x64 ;;
    MINGW*-x86_64 | MSYS*-x86_64 | CYGWIN*-x86_64) platform=win32-x64 binary=osprey-pkg.exe packed=zip runnable=() ;;
    *) echo "no released osprey-pkg for $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac
dir=$HOME/.cache/osprey-examples/osprey-pkg/$tag
archive=osprey-pkg-$tag-$platform.$packed
if [ -z "$(find "$dir" -type f -name "$binary" "${runnable[@]}" 2>/dev/null)" ]; then
    want=$(awk -v f="$archive" '$2 == f { print $1 }' "$here/scripts/osprey-pkg-version.sha256")
    [ -n "$want" ] || { echo "$archive has no SHA-256 in scripts/osprey-pkg-version.sha256" >&2; exit 1; }
    fetch=$(mktemp -d)
    trap 'rm -rf "$fetch"' EXIT
    curl -fsSL -o "$fetch/$archive" "https://github.com/Nimblesite/osprey-packages/releases/download/$tag/$archive"
    if command -v sha256sum >/dev/null; then sum=(sha256sum); else sum=(shasum -a 256); fi
    got=$("${sum[@]}" "$fetch/$archive" | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "$archive SHA-256 is $got, not the pinned $want" >&2; exit 1; }
    mkdir -p "$dir"
    case "$packed" in
        zip) unzip -q -o "$fetch/$archive" -d "$dir" ;;
        *) tar -xzf "$fetch/$archive" -C "$dir" ;;
    esac
fi
find "$dir" -type f -name "$binary" "${runnable[@]}" | head -1
