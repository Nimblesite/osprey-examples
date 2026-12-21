#!/usr/bin/env bash
# Machine-checks every Lean 4 formal verification proof under proofs/ (zero `sorry`,
# zero `admit`, zero custom `axiom`s, clean `#print axioms`), verifies every
# planted-bug mutant under proofs/mutants/ is REJECTED by Lean, and (when proofs/oracle
# exists) diffs Lean's `#eval` conformance oracle byte-for-byte against the real
# compiled Osprey production modules under GC and ARC [EXAMPLES-PROOFS].
# Usage: scripts/verify-proofs.sh [proofs_dir]
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
dir=$(cd "${1:-$here/proofs}" && pwd)
lean=${LEAN_BIN:-$("$here/scripts/lean-tool.sh")}
proofs=0
mutants=0
failed=0
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
: > "$tmp/lean-oracle.txt"

for file in "$dir"/*.lean; do
    [ -f "$file" ] || continue
    proofs=$((proofs + 1))
    name=$(basename "$file")
    if grep -nE '(^|[^[:alnum:]_])(sorry|admit|axiom|native_decide)([^[:alnum:]_]|$)' "$file" >/dev/null; then
        echo "FAIL proof $name: contains forbidden sorry/admit/axiom/native_decide"
        failed=$((failed + 1))
        continue
    fi
    theorems=()
    while IFS= read -r thm; do
        [ -n "$thm" ] && theorems+=("$thm")
    done < <(grep -oE '^[[:space:]]*((private|protected)[[:space:]]+)?(theorem|lemma)[[:space:]]+[A-Za-z0-9_]+' "$file" | awk '{print $NF}')
    if [ "${#theorems[@]}" -eq 0 ]; then
        echo "FAIL proof $name: declares no theorem or lemma"
        failed=$((failed + 1))
        continue
    fi
    if ! out=$("$lean" "$file" 2>&1); then
        printf 'FAIL proof %s\n%s\n' "$name" "$out"
        failed=$((failed + 1))
        continue
    fi
    if grep -iE 'sorryAx|warning:' <<<"$out" >/dev/null; then
        printf 'FAIL proof %s: warnings or sorryAx in Lean output\n%s\n' "$name" "$out"
        failed=$((failed + 1))
        continue
    fi
    missing_audit=""
    for thm in "${theorems[@]}"; do
        if ! grep -qE "'([^']*\\.)?${thm}' (depends on axioms:|does not depend on any axioms)" <<<"$out"; then
            missing_audit="${missing_audit}${missing_audit:+, }${thm}"
        fi
    done
    if [ -n "$missing_audit" ]; then
        echo "FAIL proof $name: missing #print axioms audit for: $missing_audit"
        failed=$((failed + 1))
        continue
    fi
    bad_axioms=$(grep -E "depends on axioms:" <<<"$out" | grep -vE '\[(propext|Classical\.choice|Quot\.sound)(, (propext|Classical\.choice|Quot\.sound))*\]' || true)
    if [ -n "$bad_axioms" ]; then
        printf 'FAIL proof %s: unexpected axiom\n%s\n' "$name" "$bad_axioms"
        failed=$((failed + 1))
        continue
    fi
    grep '^ORACLE ' <<<"$out" >> "$tmp/lean-oracle.txt" || true
    echo "PASS proof $name"
done

for file in "$dir"/mutants/*.lean; do
    [ -f "$file" ] || continue
    mutants=$((mutants + 1))
    name=$(basename "$file")
    if "$lean" "$file" >/dev/null 2>&1; then
        echo "FAIL mutant $name: planted bug unexpectedly passed Lean!"
        failed=$((failed + 1))
    else
        echo "PASS mutant $name (rejected by Lean)"
    fi
done

oracle_count=0
if [ -f "$dir/oracle/osprey.toml" ]; then
    osprey=${OSPREY:-$("$here/scripts/osprey-compiler.sh")}
    oracle_count=$(wc -l < "$tmp/lean-oracle.txt" | tr -d ' ')
    if [ "$oracle_count" -eq 0 ]; then
        echo "FAIL oracle: Lean emitted 0 ORACLE conformance rows"
        failed=$((failed + 1))
    else
        LC_ALL=C sort "$tmp/lean-oracle.txt" > "$tmp/lean-oracle.sorted"
        for mem in gc arc; do
            bin="$tmp/oracle.$mem"
            if ! "$osprey" "$dir/oracle" --compile --warnings-as-errors --quiet --memory="$mem" -o "$bin"; then
                echo "FAIL oracle builds [$mem]"
                failed=$((failed + 1))
                continue
            fi
            if ! "$bin" | LC_ALL=C sort > "$tmp/osprey-$mem.sorted"; then
                echo "FAIL oracle runs [$mem]"
                failed=$((failed + 1))
                continue
            fi
            if diff -u "$tmp/lean-oracle.sorted" "$tmp/osprey-$mem.sorted"; then
                echo "PASS oracle conformance ($oracle_count rows agree with Lean) [$mem]"
            else
                echo "FAIL oracle conformance diverged from Lean [$mem]"
                failed=$((failed + 1))
            fi
        done
    fi
fi

thresholds="$dir/../coverage-thresholds.json"
if [ -f "$thresholds" ]; then
    node -e '
        const cfg = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).formal_verification;
        const got = { proofs: Number(process.argv[2]), mutants_rejected: Number(process.argv[3]), oracle_rows: Number(process.argv[4]) };
        if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) {
            console.error("FAIL missing formal_verification floors in " + process.argv[1]);
            process.exit(1);
        }
        for (const k of ["proofs", "mutants_rejected", "oracle_rows"]) {
            const min = cfg[k];
            if (!Number.isInteger(min) || min < 1) { console.error("FAIL formal_verification." + k + " floor invalid"); process.exit(1); }
            if (got[k] < min) { console.error("FAIL formal_verification." + k + " " + got[k] + " < floor " + min); process.exit(1); }
        }
    ' "$thresholds" "$proofs" "$mutants" "$oracle_count" || failed=$((failed + 1))
fi

if [ "$proofs" -eq 0 ] || [ "$mutants" -lt "$proofs" ]; then
    echo "FAIL expected >=1 proof and >=1 mutant per proof (got $proofs proofs, $mutants mutants)"
    exit 1
fi
echo "$proofs proofs, $mutants mutants rejected, $oracle_count oracle rows, $failed failed"
[ "$failed" -eq 0 ]
