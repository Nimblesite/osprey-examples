#!/usr/bin/env bash
# Every example's checks against one compiler, under GC and ARC [EXAMPLES-SUITE]: each program builds with
# warnings as errors, each golden matches byte for byte, each suite passes with coverage, and each server E2E
# journey passes. Osprey runs the same script against its own build as the examples canary [EXAMPLES-CANARY].
# Usage: scripts/test.sh [--build | --run-cached] COMPILER [example...].
#   --build      Phase 1: compile native binaries, pre-build test suites into target/test-cache and check host targets.
#   --run-cached Phase 2: execute goldens, suites (with coverage) and E2E journeys on Phase 1 cached builds (no rebuild).
#   (default)    Build and run everything; prints "<n> checks, 0 failed". Set FAIL_FAST=1 to stop on first failure.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
mode=all
case "${1:-}" in
    --build) mode=build; shift ;;
    --run-cached) mode=run; shift ;;
esac
osprey=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
shift
examples=$here/src/osprey/examples
out=$here/target/examples
test_cache=${OSPREY_TEST_CACHE_DIR:-$here/target/test-cache}
coverage_dir=${OSPREY_COVERAGE_DIR:-}
all=(ast_map cleanarch_todo cms graphics handlers ios profiling projects prop_assert statefulhttp talon tensor_backends tui)
[ "$#" -gt 0 ] || set -- "${all[@]}"
checks=0 failed=0

# One named check: output is captured and shown only when it fails.
check() {
    local name=$1 log
    shift
    checks=$((checks + 1))
    if log=$("$@" 2>&1); then
        echo "PASS $name"
    else
        failed=$((failed + 1))
        printf 'FAIL %s\n%s\n' "$name" "$log"
        if [ "${FAIL_FAST:-0}" = 1 ]; then
            echo "$checks checks, $failed failed"
            exit 1
        fi
    fi
}

bin_of() { printf '%s/%s.%s' "$out" "$1" "$2"; }

# Compile a program or project to a native binary with every warning an error.
builds() { "$osprey" "$1" --compile --warnings-as-errors --quiet --memory="$2" -o "$(bin_of "$3" "$2")"; }

# Run a compiled binary and diff its stdout byte for byte against a golden file.
diff_bin() {
    local bin=$1 golden=$2 got
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    got=$("$bin") || return 1
    diff -u <(printf '%s\n' "$got") <(cat "$golden")
}

# Run a compiled binary and compare its stdout to an expected literal string.
expect_bin() {
    local bin=$1 expected=$2 got
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    got=$("$bin") || return 1
    diff -u <(printf '%s\n' "$got") <(printf '%s\n' "$expected")
}

# Run a program (compiling first in build/all modes, reusing the cached binary in run mode).
golden_program() {
    local label=$1 src=$2 golden=$3 mem=$4 key=$5
    if [ "$mode" != run ]; then check "$label builds [$mem]" builds "$src" "$mem" "$key"; fi
    if [ "$mode" != build ]; then check "$label golden [$mem]" diff_bin "$(bin_of "$key" "$mem")" "$golden"; fi
}

# Pre-build an `osprey test` suite into target/test-cache with coverage instrumentation (Phase 1).
prebuild_suite() {
    local dir=$1 mem=$2
    mkdir -p "$test_cache" || return 1
    (cd "$dir" && OSPREY_TEST_CACHE_DIR="$test_cache" "$osprey" test . --memory="$mem" --filter build-only --coverage-json "$test_cache/build-only.json" >/dev/null) || return 1
    printf '%s' "$PATH" > "$test_cache/path" || return 1
}

# A cached binary is found again only under the PATH it was built with.
use_cached_path() {
    [ -d "$test_cache" ] || { echo "missing cached test directory: $test_cache"; return 1; }
    if [ -f "$test_cache/path" ]; then PATH=$(cat "$test_cache/path") && export PATH; fi
}

# Run a suite whose every test must fail, and require exactly `want` failures and no pass.
suite_refuses() {
    local dir=$1 mem=$2 want=$3 cov=${coverage_dir:-$out} report
    mkdir -p "$cov" || return 1
    if [ "$mode" = run ]; then use_cached_path || return 1; fi
    ! report=$(cd "$dir" && OSPREY_TEST_CACHE_DIR="$test_cache" "$osprey" test . --memory="$mem" --coverage-json "$cov/refused-$mem.json" 2>&1) || { printf 'the suite passed:\n%s\n' "$report"; return 1; }
    grep -qxF "# tests=$want passed=0 failed=$want skipped=0" <<<"$report" || { echo "expected $want failing tests"; printf '%s\n' "$report"; return 1; }
}

# Run an `osprey test` suite, requiring exactly `want` tests: one that stops partway may still exit 0 (osprey#864).
# Verifies zero recompilation in --run-cached mode and writing coverage JSON.
run_suite() {
    local dir=$1 mem=$2 cov_name=$3 want=$4 report before=0 after=0
    local extra=()
    if [ -n "$coverage_dir" ]; then
        mkdir -p "$coverage_dir" || return 1
        extra+=(--coverage-json "$coverage_dir/${cov_name}-${mem}.json")
    fi
    if [ "$mode" = run ]; then
        use_cached_path || return 1
        before=$(find "$test_cache" -name 'suite-*.out' | wc -l | tr -d ' ')
        [ "$before" -gt 0 ] || { echo "no pre-built test binaries in $test_cache"; return 1; }
        report=$(cd "$dir" && OSPREY_TEST_CACHE_DIR="$test_cache" "$osprey" test . --memory="$mem" "${extra[@]}") || { printf '%s\n' "$report"; return 1; }
        after=$(find "$test_cache" -name 'suite-*.out' | wc -l | tr -d ' ')
        [ "$after" -eq "$before" ] || { echo "cached test run rebuilt a suite binary ($before -> $after)"; return 1; }
    else
        report=$(cd "$dir" && OSPREY_TEST_CACHE_DIR="$test_cache" "$osprey" test . --memory="$mem" "${extra[@]}") || { printf '%s\n' "$report"; return 1; }
    fi
    grep -xF "# tests=$want passed=$want failed=0 skipped=0" <<<"$report" || { echo "expected $want passing tests"; printf '%s\n' "$report"; return 1; }
}

fetch_ast_td() {
    mkdir -p "$here/target/osprey" "$here/target/ast-map/probes" || return 1
    if [ -n "${OSPREY_AST:-}" ]; then
        [ "$OSPREY_AST" -ef "$here/target/osprey/ast.td" ] || cp "$OSPREY_AST" "$here/target/osprey/ast.td" || return 1
    elif [ ! -s "$here/target/osprey/ast.td" ]; then
        local tag
        tag=$(tr -d '[:space:]' < "$here/scripts/osprey-version") || return 1
        curl -fsSL -o "$here/target/osprey/ast.td" "https://raw.githubusercontent.com/Nimblesite/osprey/$tag/src/toolchain/schemas/ast.td" || return 1
    fi
}

run_ast_map_bin() {
    local bin=$1 log last
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    mkdir -p "$here/target/ast-map/probes" || return 1
    [ -s "$here/target/osprey/ast.td" ] || fetch_ast_td || return 1
    log=$(cd "$here" && OSPREY_BIN="$osprey" "$bin") || { printf '%s\n' "$log"; return 1; }
    last=$(printf '%s\n' "$log" | tail -n 1)
    grep -qE ' 0 problems$' <<<"$last" || { printf '%s\n' "$log"; return 1; }
    cp "$examples/ast_map/map/index.html" "$examples/ast_map/map/map.css" "$examples/ast_map/map"/*.js "$here/target/ast-map/" || return 1
}

ast_map() {
    if [ "$mode" != run ]; then
        check "ast_map ast.td ready" fetch_ast_td
        for m in gc arc; do check "ast_map builds [$m]" builds "$examples/ast_map/map/ast-map.py" "$m" ast_map; done
    fi
    if [ "$mode" != build ]; then
        for m in gc arc; do check "ast_map 0 problems [$m]" run_ast_map_bin "$(bin_of ast_map "$m")"; done
    fi
}

# Print how many doc examples `osprey --doctests` ran, failing unless at least one ran and all passed.
doctests_run() {
    local out
    out=$("$osprey" "$1" --doctests --quiet 2>&1) || { printf '%s\n' "$out"; return 1; }
    grep -xE 'doctests: [1-9][0-9]* passed, 0 failed' <<<"$out" | grep -oE '[1-9][0-9]* passed' | cut -d' ' -f1 | grep . ||
        { printf '%s\n' "$out"; return 1; }
}

# Verify exactly `want` of a project's own doc examples pass. The run also counts those of a package whose sources the
# project compiles, so `package` is counted on its own and taken off: a package update never changes `want`.
run_doctests() {
    local dir=$1 want=$2 package=${3:-} ran theirs=0
    ran=$(doctests_run "$dir") || { echo "$ran"; return 1; }
    [ -z "$package" ] || theirs=$(doctests_run "$package") || { echo "$theirs"; return 1; }
    [ $((ran - theirs)) -eq "$want" ] ||
        { echo "expected $want passing doctests, got $((ran - theirs)) ($ran run, $theirs of them in ${package:-no package})"; return 1; }
}

cleanarch_journey() { CLEANARCH_BIN_GC="$(bin_of cleanarch_todo gc)" CLEANARCH_BIN_ARC="$(bin_of cleanarch_todo arc)" node "$here/scripts/test-cleanarch.mjs"; }

cleanarch_todo() {
    for m in gc arc; do
        if [ "$mode" != run ]; then
            check "cleanarch_todo builds [$m]" builds "$examples/cleanarch_todo" "$m" cleanarch_todo
            check "cleanarch_todo suite builds [$m]" prebuild_suite "$examples/cleanarch_todo/test" "$m"
        fi
        if [ "$mode" != build ]; then
            check "cleanarch_todo suite [$m]" run_suite "$examples/cleanarch_todo/test" "$m" cleanarch_todo 110
        fi
    done
    if [ "$mode" != build ]; then
        check "cleanarch_todo doctests" run_doctests "$examples/cleanarch_todo" 22
        check "cleanarch_todo HTTP E2E [gc, arc]" cleanarch_journey
    fi
}

# The Git CMS API journey under GC and ARC, serving a stand-in for Osprey Native's editor build [CMS-E2E].
cms_journey() {
    CMS_EDITOR_DIR="$examples/cms/tests/editor-shell" \
    CMS_BIN_GC="$(bin_of cms gc)" \
    CMS_BIN_ARC="$(bin_of cms arc)" \
    OSPREY="$osprey" \
    node "$examples/cms/tests/e2e.mjs"
}

# The server must refuse to start on an unsafe setting, saying which [CMS-CONFIG]: these settings reach a shell
# line, so a server that starts instead (it is stopped after five seconds) fails the check.
cms_refuses() {
    local want=$1 bin got pid tick=0
    bin=$(bin_of cms gc)
    shift
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    got=$(mktemp)
    env -i PATH="$PATH" "$@" "$bin" >"$got" 2>&1 &
    pid=$!
    while kill -0 "$pid" 2>/dev/null && [ "$tick" -lt 50 ]; do sleep 0.1; tick=$((tick + 1)); done
    if kill "$pid" 2>/dev/null; then echo "the server started with: $*"; rm -f "$got"; return 1; fi
    diff -u "$got" <(printf 'Osprey CMS cannot start: %s\n' "$want") && rm -f "$got"
}

# A site with a single root folder starts: the refusals above must not be all the server can do.
cms_starts() {
    local bin site got pid tick=0 port rc=0
    bin=$(bin_of cms gc)
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    port=$(node "$here/scripts/http-journey.mjs") || return 1
    site=$(mktemp -d)
    got="$site.out"
    env -i PATH="$PATH" "CMS_REPO=$site" CMS_ROOTS=content "CMS_PORT=$port" "$bin" >"$got" 2>&1 &
    pid=$!
    while ! grep -qF "Osprey CMS editing $site on http://127.0.0.1:$port/" "$got" && [ "$tick" -lt 50 ]; do sleep 0.1; tick=$((tick + 1)); done
    [ "$tick" -lt 50 ] || { cat "$got"; rc=1; }
    kill "$pid" 2>/dev/null
    rm -rf "$got" "$site"
    return "$rc"
}

cms_settings() {
    local site repo quotes="CMS_AUTHOR_NAME and CMS_AUTHOR_EMAIL may not hold quotes or line breaks" setting
    site=$(mktemp -d)
    repo="CMS_REPO=$site"
    check "cms refuses a missing repository" cms_refuses "CMS_REPO must name the site's git working tree"
    check "cms refuses a repository path with a space" cms_refuses "CMS_REPO may only use A-Z a-z 0-9 . _ - /: /tmp/a b" "CMS_REPO=/tmp/a b"
    for setting in "content,../etc" ".git" "" "content," "a/b" "a;b" "content,.hidden"; do
        check "cms refuses the roots '$setting'" cms_refuses "CMS_ROOTS must be plain folder names: $setting" "$repo" "CMS_ROOTS=$setting"
    done
    check "cms starts with one root folder" cms_starts
    for setting in abc "" 12x; do
        check "cms refuses the port '$setting'" cms_refuses "CMS_PORT must be a whole number: $setting" "$repo" "CMS_PORT=$setting"
    done
    for setting in "CMS_AUTHOR_NAME=a'b" $'CMS_AUTHOR_NAME=a\nb' $'CMS_AUTHOR_NAME=a\rb' "CMS_AUTHOR_EMAIL=x'@y" $'CMS_AUTHOR_EMAIL=a\nb' $'CMS_AUTHOR_EMAIL=a\rb'; do
        check "cms refuses an author setting with a quote or line break" cms_refuses "$quotes" "$repo" "$setting"
    done
    rmdir "$site"
}

cms() {
    for m in gc arc; do
        if [ "$mode" != run ]; then
            check "cms builds [$m]" builds "$examples/cms" "$m" cms
            check "cms suite builds [$m]" prebuild_suite "$examples/cms/test" "$m"
        fi
        if [ "$mode" != build ]; then
            check "cms suite [$m]" run_suite "$examples/cms/test" "$m" cms 3
        fi
    done
    if [ "$mode" != build ]; then
        cms_settings
        check "cms API journey [gc, arc]" cms_journey
    fi
}

# Link a scene against the windowless bridge: the C driver Osprey links with gets one more source file.
builds_headless() { OSPREY_CC="$examples/graphics/headless/cc.sh" builds "$@"; }

# Every scene, unchanged, for 660 frames of a stepped clock with no window or GPU [EXAMPLES-GRAPHICS-HEADLESS], and
# the maths they share at the angles no frame reaches.
graphics() {
    local scene m
    for scene in character kali opal; do
        for m in gc arc; do
            if [ "$mode" != run ]; then check "graphics $scene builds [$m]" builds_headless "$examples/graphics/$scene" "$m" "graphics_$scene"; fi
            if [ "$mode" != build ]; then
                check "graphics $scene golden [$m]" diff_bin "$(bin_of "graphics_$scene" "$m")" "$examples/graphics/$scene/headless.expectedoutput"
            fi
        done
    done
    for m in gc arc; do
        if [ "$mode" != run ]; then check "graphics suite builds [$m]" prebuild_suite "$examples/graphics/test" "$m"; fi
        if [ "$mode" != build ]; then check "graphics suite [$m]" run_suite "$examples/graphics/test" "$m" graphics 5; fi
    done
}

# The property helpers the suites share: what they must accept, and what they must fail.
prop_assert() {
    local dir=$here/scripts/prop_assert
    for m in gc arc; do
        if [ "$mode" != run ]; then
            check "prop_assert suite builds [$m]" prebuild_suite "$dir/test" "$m"
            check "prop_assert refused suite builds [$m]" prebuild_suite "$dir/refused" "$m"
        fi
        if [ "$mode" != build ]; then
            check "prop_assert suite [$m]" run_suite "$dir/test" "$m" prop_assert 4
            check "prop_assert fails every refused case [$m]" suite_refuses "$dir/refused" "$m" 5
        fi
    done
}

handlers() {
    local golden program base ext
    for golden in "$examples"/handlers/*.expectedoutput; do
        base=$(basename "${golden%.expectedoutput}")
        for ext in osp ospml; do
            program="${golden%.expectedoutput}.$ext"
            for m in gc arc; do
                golden_program "handlers ${base}.${ext}" "$program" "$golden" "$m" "handlers_${base}_${ext}"
            done
        done
    done
    for ext in osp ospml; do
        golden_program "handlers open-rows.${ext}" "$examples/handlers/open-rows.$ext" "$examples/handlers/open-rows.expectedoutput" ownership "handlers_open-rows_${ext}"
    done
    for m in gc arc ownership; do
        if [ "$mode" != run ]; then check "handlers staging-scope.osp builds [$m]" builds "$examples/handlers/staging-scope.osp" "$m" handlers_staging_scope; fi
        if [ "$mode" != build ]; then check "handlers staging-scope.osp runs [$m]" expect_bin "$(bin_of handlers_staging_scope "$m")" "static=1 dynamic=1"; fi
    done
}

ios() {
    if [ "$mode" != run ]; then
        for target in macos ios-sim ios; do
            check "ios app checks [$target]" "$osprey" "$examples/ios/app.osp" --check --target="$target" --memory=arc --warnings-as-errors --quiet
        done
    fi
}

check_words_arc_leaks() {
    local bin=$1 log
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    log=$(OSPREY_ARC_DEBUG=1 "$bin" 2>&1) || { printf '%s\n' "$log"; return 1; }
    if ! { grep -qF "characters: 488894" <<<"$log" && grep -qF "0 live objects" <<<"$log"; }; then
        printf '%s\n' "$log"
        return 1
    fi
}

profiling() {
    for m in gc arc ownership; do
        if [ "$mode" != run ]; then
            for p in busy words; do check "profiling $p.osp builds [$m]" builds "$examples/profiling/$p.osp" "$m" "profiling_$p"; done
        fi
        if [ "$mode" != build ]; then
            check "profiling words.osp runs [$m]" expect_bin "$(bin_of profiling_words "$m")" "characters: 488894"
        fi
    done
    if [ "$mode" != build ]; then
        check "profiling words.osp ARC 0 live objects" check_words_arc_leaks "$(bin_of profiling_words arc)"
    fi
}

# A planted bug must be refused at compile time with the named diagnostic [EXAMPLES-BOUNDED]: the project is
# copied beside a link to the laid packages, one file is edited, and `--check` has to fail with `want`.
bounded_refuses() {
    local file=$1 edit=$2 want=$3 tmp copy log
    tmp=$(mktemp -d)
    copy=$tmp/src/osprey/examples/projects/four_flavors
    mkdir -p "$(dirname "$copy")"
    cp -R "$examples/projects/four_flavors" "$copy"
    ln -s "$here/src/osprey/packages" "$tmp/src/osprey/packages"
    sed "$edit" "$examples/projects/four_flavors/src/$file" >"$copy/src/$file"
    if cmp -s "$examples/projects/four_flavors/src/$file" "$copy/src/$file"; then
        rm -rf "$tmp"; echo "the edit '$edit' changed nothing in $file"; return 1
    fi
    if log=$("$osprey" "$copy" --check --quiet 2>&1); then
        rm -rf "$tmp"; echo "compiled with the planted bug: $edit"; return 1
    fi
    rm -rf "$tmp"
    grep -qF "$want" <<<"$log" || { printf 'expected "%s", got:\n%s\n' "$want" "$log"; return 1; }
}

four_flavors_bounds() {
    check "four_flavors refuses a zero rounding step" bounded_refuses pricing.ts 's/nearest(5,/nearest(0,/' \
        "bounded/out-of-range: argument \`step\` to \`nearest\` is in [0, 0], outside [1, 1000000]"
    check "four_flavors refuses a negative price" bounded_refuses main.ts 's/price(7)/price(-7)/' \
        "bounded/out-of-range: argument \`dollars\` to \`price\` is in [-7, -7], outside [0, 10000000]"
    check "four_flavors refuses tax before cents" bounded_refuses pricing.ts 's/with_tax(cents(dollars))/cents(with_tax(dollars))/' \
        "bounded/out-of-range: argument \`dollars\` to \`cents\` is in [0, 1100000000], outside [0, 10000000]"
    check "four_flavors refuses a tax result promise that is too narrow" bounded_refuses tax.py 's/result in 0..1100000000/result in 0..1000000000/' \
        "bounded/out-of-range: the result of \`with_tax\` is in [0, 1100000000], outside [0, 1000000000]"
    check "four_flavors refuses an unbounded price" bounded_refuses pricing.ts '/@bound dollars/d' \
        "bounded/unknown: argument \`dollars\` to \`cents\` has no bound"
    check "four_flavors refuses a wider cents input than its promise covers" bounded_refuses units.osp 's/dollars in 0..10000000/dollars in 0..20000000/' \
        "bounded/out-of-range: the result of \`cents\`"
}

projects() {
    for m in gc arc ownership; do
        golden_program "four_flavors" "$examples/projects/four_flavors" "$examples/projects/four_flavors/expectedoutput" "$m" four_flavors
    done
    if [ "$mode" != run ]; then four_flavors_bounds; fi
    for m in gc arc; do
        if [ "$mode" != run ]; then check "four_flavors suite builds [$m]" prebuild_suite "$examples/projects/four_flavors/test" "$m"; fi
        if [ "$mode" != build ]; then check "four_flavors suite [$m]" run_suite "$examples/projects/four_flavors/test" "$m" four_flavors 4; fi
    done
}

statefulhttp_journey() {
    STATEFULHTTP_BIN_GC="$(bin_of statefulhttp_server gc)" \
    STATEFULHTTP_BIN_ARC="$(bin_of statefulhttp_server arc)" \
    OSPREY="$osprey" \
    node "$here/scripts/test-statefulhttp.mjs"
}

statefulhttp() {
    for m in gc arc; do
        if [ "$mode" != run ]; then
            check "statefulhttp server builds [$m]" builds "$examples/statefulhttp/server.osp" "$m" statefulhttp_server
            check "statefulhttp client builds [$m]" builds "$examples/statefulhttp/client" "$m" statefulhttp_client
            check "statefulhttp client suite builds [$m]" prebuild_suite "$examples/statefulhttp/client/test" "$m"
        fi
        if [ "$mode" != build ]; then
            check "statefulhttp client suite [$m]" run_suite "$examples/statefulhttp/client/test" "$m" statefulhttp_client 5
        fi
    done
    if [ "$mode" != build ]; then
        check "statefulhttp HTTP E2E [gc, arc]" statefulhttp_journey
    fi
}

run_talon_golden() {
    local bin=$1 rc=0
    rm -f /tmp/talon_bank.db /tmp/talon_bank.hold
    diff_bin "$bin" "$examples/talon/backend/expectedoutput" || rc=$?
    rm -f /tmp/talon_bank.db /tmp/talon_bank.hold
    return "$rc"
}

talon_journey() { TALON_BIN_GC="$(bin_of talon_backend gc)" TALON_BIN_ARC="$(bin_of talon_backend arc)" node "$here/scripts/test-talon.mjs"; }

talon() {
    for m in gc arc; do
        if [ "$mode" != run ]; then
            check "talon backend builds [$m]" builds "$examples/talon/backend" "$m" talon_backend
            check "talon backend suite builds [$m]" prebuild_suite "$examples/talon/backend/test" "$m"
        fi
        if [ "$mode" != build ]; then
            check "talon backend suite [$m]" run_suite "$examples/talon/backend/test" "$m" talon 19
            check "talon backend golden [$m]" run_talon_golden "$(bin_of talon_backend "$m")"
        fi
    done
    if [ "$mode" != build ]; then
        check "talon HTTP E2E [gc, arc]" talon_journey
        check "talon backend doctests" run_doctests "$examples/talon/backend/test" 7 "$here/src/osprey/packages/prop"
    fi
}

run_tensor_generate() {
    local bin=$1 got
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    got=$("$bin") || return 1
    if ! { grep -qF "total 20.0" <<<"$got" && grep -qF "find 2" <<<"$got" && grep -qF "size 4 at 4.0" <<<"$got" && grep -qF "product 28.0 88.0" <<<"$got"; }; then
        printf '%s\n' "$got"
        return 1
    fi
    if [ "$(uname -s)" = Darwin ]; then
        [ "$(grep -cF "product 28.0 88.0" <<<"$got")" -eq 2 ] || { printf '%s\n' "$got"; return 1; }
    fi
}

run_tensor_py_generate() {
    local bin=$1 got
    [ -x "$bin" ] || { echo "missing cached binary: $bin"; return 1; }
    got=$("$bin") || return 1
    grep -qF "lists 11.0 22.0" <<<"$got" || { printf '%s\n' "$got"; return 1; }
    if [ "$(uname -s)" = Darwin ]; then
        grep -qF "device 2.0 4.0" <<<"$got" || { printf '%s\n' "$got"; return 1; }
    fi
}

tensor_backends() {
    for m in gc arc; do
        if [ "$mode" != run ]; then
            check "tensor_backends generate builds [$m]" builds "$examples/tensor_backends/generate" "$m" tensor_generate
            check "tensor_backends train builds [$m]" builds "$examples/tensor_backends/train" "$m" tensor_train
            check "tensor_backends python/generate builds [$m]" builds "$examples/tensor_backends/python/generate" "$m" tensor_py_generate
        fi
        if [ "$mode" != build ]; then
            check "tensor_backends train runs [$m]" expect_bin "$(bin_of tensor_train "$m")" "$(printf 'gate [2.0, 2.0]\nstep [0.0, 0.0]')"
            check "tensor_backends generate runs [$m]" run_tensor_generate "$(bin_of tensor_generate "$m")"
            check "tensor_backends python/generate runs [$m]" run_tensor_py_generate "$(bin_of tensor_py_generate "$m")"
        fi
    done
}

tui() {
    for m in gc arc; do
        if [ "$mode" != run ]; then
            check "tui api_browser.osp builds [$m]" builds "$examples/tui" "$m" tui
            check "tui suite builds [$m]" prebuild_suite "$examples/tui/test" "$m"
        fi
        if [ "$mode" != build ]; then
            check "tui suite [$m]" run_suite "$examples/tui/test" "$m" tui 11
        fi
    done
}

mkdir -p "$out"
for example in "$@"; do
    case " ${all[*]} " in *" $example "*) "$example" ;; *) echo "no such example: $example" >&2; exit 2 ;; esac
done
echo "$checks checks, $failed failed"
[ "$failed" -eq 0 ]
