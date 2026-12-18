#!/usr/bin/env bash
# Every example's checks against one compiler, under GC and ARC [EXAMPLES-SUITE]: each program builds with
# warnings as errors, each golden matches byte for byte and each suite passes. Osprey runs the same script against
# its own build as the examples canary, so a compiler change that breaks an example is caught before it merges.
# Usage: scripts/test.sh COMPILER [example...]. With no example, every one runs. Prints "<n> checks, 0 failed".
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
build_only=false
if [ "${1:-}" = --build ]; then build_only=true; shift; fi
osprey=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
shift
examples=$here/src/osprey/examples
out=$here/target/examples
all=(ast_map cleanarch_todo cms graphics handlers ios profiling projects statefulhttp talon tensor_backends tui)
[ "$#" -gt 0 ] || set -- "${all[@]}"
checks=0 failed=0

# One named check: its command's output is kept and shown only when it fails.
check() {
    local name=$1 log
    shift
    checks=$((checks + 1))
    if log=$("$@" 2>&1); then echo "PASS $name"; else failed=$((failed + 1)); printf 'FAIL %s\n%s\n' "$name" "$log"; fi
}

# A program or project builds to a native binary with every warning an error.
builds() { "$osprey" "$1" --compile --warnings-as-errors --quiet --memory="$2" -o "$out/$(basename "$1").$2"; }

# A program or project prints its golden byte for byte.
prints() {
    if "$build_only"; then builds "$1" "$3"; return; fi
    local got
    got=$("$osprey" "$1" --run --quiet --memory="$3") || return 1
    diff <(printf '%s\n' "$got") <(cat "$2")
}

# An `osprey test` suite passes, and runs at least one test.
passes() {
    if "$build_only"; then "$osprey" "$1" --check --warnings-as-errors --quiet --memory="$2"; return; fi
    local report
    report=$(cd "$1" && "$osprey" test . --memory="$2") || { printf '%s\n' "$report"; return 1; }
    grep -E '^# tests=([1-9][0-9]*) passed=\1 failed=0 skipped=0$' <<<"$report" || { printf '%s\n' "$report"; return 1; }
}

ast_map() { check "ast_map" make -C "$here" --no-print-directory _ast-map OSPREY="$osprey"; }
cleanarch_todo() { for m in gc arc; do check "cleanarch_todo suite [$m]" passes "$examples/cleanarch_todo/test" "$m"; done; }
# The Git CMS API journey under GC and ARC, serving a stand-in for Osprey Native's editor build [CMS-E2E].
cms_journey() { CMS_EDITOR_DIR="$examples/cms/tests/editor-shell" OSPREY="$osprey" node "$examples/cms/tests/e2e.mjs"; }
cms() {
    for m in gc arc; do check "cms builds [$m]" builds "$examples/cms" "$m"; done
    if ! "$build_only"; then check "cms API journey [gc, arc]" cms_journey; fi
}
graphics() {
    for scene in character kali opal; do check "graphics $scene builds" "$osprey" "$examples/graphics/$scene" --check --warnings-as-errors --quiet; done
}
handlers() {
    local golden program
    for golden in "$examples"/handlers/*.expectedoutput; do
        for program in "${golden%.expectedoutput}".osp "${golden%.expectedoutput}".ospml; do
            for m in gc arc; do check "handlers $(basename "$program") [$m]" prints "$program" "$golden" "$m"; done
        done
    done
    check "handlers staging-scope.osp builds" builds "$examples/handlers/staging-scope.osp" gc
}
ios() { check "ios app builds for macOS" "$osprey" "$examples/ios/app.osp" --check --target=macos --warnings-as-errors --quiet; }
profiling() { for p in busy words; do check "profiling $p.osp builds" builds "$examples/profiling/$p.osp" arc; done; }
projects() {
    for m in gc arc; do check "four_flavors prints [$m]" prints "$examples/projects/four_flavors" "$examples/projects/four_flavors/expectedoutput" "$m"; done
}
statefulhttp() {
    check "statefulhttp server builds" builds "$examples/statefulhttp/server.osp" gc
    check "statefulhttp task board builds" builds "$examples/statefulhttp/client" gc
}
talon() {
    for m in gc arc; do check "talon backend suite [$m]" passes "$examples/talon/backend/test" "$m"; done
    check "talon backend builds" builds "$examples/talon/backend" gc
}
tensor_backends() {
    for p in generate train python/generate; do check "tensor_backends $p builds" "$osprey" "$examples/tensor_backends/$p" --check --warnings-as-errors --quiet; done
}
tui() { check "tui api_browser.osp builds" builds "$examples/tui" gc; }

mkdir -p "$out"
for example in "$@"; do
    case " ${all[*]} " in *" $example "*) "$example" ;; *) echo "no such example: $example" >&2; exit 2 ;; esac
done
echo "$checks checks, $failed failed"
[ "$failed" -eq 0 ]
