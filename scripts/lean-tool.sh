#!/usr/bin/env bash
# Pinned Lean 4.25.0 binary for formal verification proofs [EXAMPLES-PROOFS].
# Uses an already-installed Lean 4.25.0 on PATH/elan, or fetches the official
# release archive verified against its hardcoded SHA-256 into ~/.cache/osprey-examples/lean.
set -euo pipefail
version=4.25.0
is_pinned() {
    local out
    [ -x "$1" ] || return 1
    out=$("$1" --version 2>/dev/null || true)
    grep -qF "version $version" <<<"$out"
}
for candidate in "$(command -v lean 2>/dev/null || true)" "$HOME/.elan/bin/lean"; do
    if [ -n "$candidate" ] && is_pinned "$candidate"; then
        echo "$candidate"
        exit 0
    fi
done
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64)
        archive="lean-$version-darwin_aarch64.tar.zst"
        want=b83e095def96b4cf814c8e4e2222bbf3d64f55f448455e131e067f1fed491e30
        ;;
    Linux-x86_64)
        archive="lean-$version-linux.tar.zst"
        want=97bee7bda676ca54f4b1cebe323242a08323d75134fecd1ba31cee4db66abb8a
        ;;
    *) echo "no pinned Lean $version archive for $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac
cache=${1:-$HOME/.cache/osprey-examples/lean/$version}
bin=$cache/bin/lean
if ! is_pinned "$bin"; then
    fetch=$(mktemp -d)
    trap 'rm -rf "$fetch"' EXIT
    curl -fsSL -o "$fetch/$archive" "https://github.com/leanprover/lean4/releases/download/v$version/$archive"
    if command -v sha256sum >/dev/null; then sum=(sha256sum); else sum=(shasum -a 256); fi
    got=$("${sum[@]}" "$fetch/$archive" | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "$archive SHA-256 is $got, not the pinned $want" >&2; exit 1; }
    mkdir -p "$cache.part"
    tar --zstd -xf "$fetch/$archive" --strip-components=1 -C "$cache.part"
    rm -rf "$cache"
    mv "$cache.part" "$cache"
fi
is_pinned "$bin" || { echo "$bin is not Lean $version" >&2; exit 1; }
echo "$bin"
