#!/usr/bin/env bash
# [PROOF-GUARD] Fails the build on a fake proof. The same script sits in every Nimblesite repository.
#
# 1. Every proof file (Lean, SMT, TLA+, Dafny, Muro, Why3, Coq, and any Rust file with a Kani harness) has a line in
#    proof-guard/manifest.txt, `path | kind | evidence | runner`, that says what ties it to the code users run. The
#    guard checks that the tie is there:
#      source         the file IS shipped code, built into the product from this very source. Evidence: a file that names it.
#      proves-source  theorems about a `source` file. Evidence: that file. The proof must import it.
#      proves-ir      theorems about what the compiler emits for shipped code. Evidence: the script that emits it and names the proof.
#      replays        a model whose cases a test runs on the shipped function. Evidence: `table;test`: the table the model
#                     emits and the test that reads it. A make, shell or workflow file must name the table too (the diff step).
#      kani           Kani harnesses inside a shipped crate. Evidence: that crate's Cargo.toml.
#      tool           an auditor or build file that proves nothing about the product. It may hold no theorem.
#      fixture        test input, not a proof about this repository. Evidence: the test that names it or its folder.
#      condemned      tied to nothing and waiting for deletion. Evidence: why it still exists. Runner: the date (YYYY-MM-DD)
#                     after which the build fails. No document may cite it as a proof.
#    A proof nothing ties to shipped code has no kind: delete it. Calling it "a model" is not a tie.
# 2. A Lean proof holds no `sorry`, `admit`, `native_decide` or `axiom`; a proof holds at least one theorem; and CI runs
#    it: its runner (a make target, `make <target>` or a script path) exists and a workflow names it.
# 3. A line of a document that says proved, proves, theorem, formally verified, machine-checked or the like names the
#    tied proof file that backs it, on that line.
# 4. No assertion is hollow: `assert!(true)`, `assert.ok(true)`, `expect (true, true)` and their like pass whatever the
#    code does.
# A sentence that is no claim, or an assertion that sits in test input, has a line in proof-guard/allow.txt,
# `path glob | phrase on the line, or * | reason`. An allow line that matches nothing fails, so the list cannot rot.
#
# Usage: proof-guard.sh    (PROOF_GUARD_ROOT, PROOF_GUARD_CONFIG and PROOF_GUARD_TODAY override the repository, the lists and the date)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=${PROOF_GUARD_ROOT:-$(git -C "$here" rev-parse --show-toplevel)}
config=${PROOF_GUARD_CONFIG:-$here/proof-guard}
today=${PROOF_GUARD_TODAY:-$(date -u +%Y-%m-%d)}
manifest=$config/manifest.txt
allow=$config/allow.txt
lists=$(basename "$config")
cd "$root"
[ -f "$manifest" ] || { echo "proof-guard: $manifest is missing"; exit 1; }
[ -f "$allow" ] || { echo "proof-guard: $allow is missing"; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
fail=$work/failures
: > "$fail"
say() { echo "$*" >> "$fail"; }
tracked() { git -c core.quotepath=off ls-files -co --exclude-standard -- "$@"; }
trim() { printf '%s' "$1" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'; }
names() { [ -f "$1" ] && grep -qF -- "$(basename "$2")" "$1"; }

# Lean source without comments and string literals, so a comment that says "no sorry" is not a sorry.
code() {
  case "$1" in
    *.lean) awk '{ out = ""; i = 1; n = length($0)
        while (i <= n) { two = substr($0, i, 2); one = substr($0, i, 1)
          if (depth > 0) { if (two == "-/") { depth--; i += 2 } else if (two == "/-") { depth++; i += 2 } else i++; continue }
          if (two == "/-") { depth++; i += 2; continue }
          if (two == "--") break
          if (one == "\"") { i++; while (i <= n && substr($0, i, 1) != "\"") { if (substr($0, i, 1) == "\\") i++; i++ }; i++; out = out "\"\""; continue }
          out = out one; i++ }
        print out }' "$1" ;;
    *.smt2|*.smt) sed 's/;.*$//' "$1" ;;
    *) cat "$1" ;;
  esac
}
forbidden="(^|[^A-Za-z0-9_.'])(sorry|admit|native_decide)([^A-Za-z0-9_']|\$)|(^|[[:space:]])axiom[[:space:]]"
has_theorem() {
  case "$1" in
    *.lean) grep -qE '(^|[]@[:space:]])(theorem|lemma)[[:space:]]+[^[:space:]]' "$2" ;;
    *.smt2|*.smt) grep -qF 'check-sat' "$2" ;;
    *.rs) grep -qF 'kani::proof' "$2" ;;
    *) return 0 ;;
  esac
}
has_target() {
  local file
  while IFS= read -r file; do
    if [ -f "$file" ] && grep -qE "^$1:" "$file"; then return 0; fi
  done < <(tracked 'Makefile' 'GNUmakefile' '*.mk')
  return 1
}
# regenerated TABLE TEST: a make, shell or workflow file other than the test names the table.
regenerated() {
  local file
  while IFS= read -r file; do
    if [ "$file" != "$2" ] && names "$file" "$1"; then return 0; fi
  done < <(tracked 'Makefile' 'GNUmakefile' '*.mk' '*.sh' '.github/workflows/*')
  return 1
}
# A runner is a script path, a make target, or `make <target>`; a workflow must name it.
runner_problem() {
  local runner=$1 target
  if [ -z "$runner" ] || [ "$runner" = - ]; then echo "it names no runner"; return; fi
  target=${runner##* }
  case "$runner" in
    */*) [ -f "$target" ] || { echo "its runner '$runner' is no file"; return; } ;;
    *) has_target "$target" || { echo "its runner '$runner' is no make target"; return; } ;;
  esac
  if [ ! -d .github/workflows ] || ! grep -rqF -- "$runner" .github/workflows; then echo "no workflow names its runner '$runner'"; fi
}

entries=$work/entries
grep -vE '^[[:space:]]*(#|$)' "$manifest" > "$entries" || true
kind_of() { awk -F'|' -v want="$1" '{ p = $1; gsub(/^[ \t]+|[ \t]+$/, "", p); if (p == want) { k = $2; gsub(/^[ \t]+|[ \t]+$/, "", k); print k; exit } }' "$entries"; }
files=$work/files
tracked > "$files"
proofs=$work/proofs
{ tracked '*.lean' '*.smt2' '*.smt' '*.tla' '*.dfy' '*.muro' '*.mlw' '*.v'
  git -c core.quotepath=off grep -lF --untracked 'kani::proof' -- '*.rs' || [ $? -eq 1 ]
} | LC_ALL=C sort -u > "$proofs"
while IFS= read -r file; do
  [ -f "$file" ] || continue
  [ -n "$(kind_of "$file")" ] || say "$file is a proof file with no line in $lists/manifest.txt: say what shipped code it is tied to, or delete it"
done < "$proofs"
dups=$(awk -F'|' '{ p = $1; gsub(/^[ \t]+|[ \t]+$/, "", p); print p }' "$entries" | LC_ALL=C sort | uniq -d | tr '\n' ' ')
[ -z "$dups" ] || say "$lists/manifest.txt lists a file twice: $dups"
tied=$work/tied
condemned=$work/condemned
: > "$tied"
: > "$condemned"
while IFS='|' read -r path kind evidence runner; do
  path=$(trim "$path"); kind=$(trim "$kind"); evidence=$(trim "$evidence"); runner=$(trim "$runner")
  if ! grep -qxF -- "$path" "$files" || [ ! -f "$path" ]; then say "$lists/manifest.txt names $path, which is not a tracked file"; continue; fi
  text=$work/code
  code "$path" > "$text"
  case "$kind" in
    source)
      names "$evidence" "$path" || names "$evidence" "$(basename "$path" .lean)" || say "$path: '$evidence' never uses this file, so nothing shows it is shipped code" ;;
    proves-source)
      [ "$(kind_of "$evidence")" = source ] || say "$path: '$evidence' is not a 'source' line of the manifest, so these theorems are about no shipped code"
      grep -qE "^import[[:space:]]+([A-Za-z0-9_.«»]+\.)?$(basename "$evidence" .lean)[[:space:]]*\$" "$text" || say "$path does not import $evidence: a proof about a copy of the code is not a proof of the code" ;;
    proves-ir)
      names "$evidence" "$path" || say "$path: '$evidence' must exist and name $(basename "$path"): the script that emits the IR and checks these theorems on it" ;;
    replays)
      table=${evidence%%;*}; replay=${evidence#*;}
      if [ "$table" = "$evidence" ] || [ ! -f "$table" ] || [ ! -f "$replay" ]; then say "$path: evidence must be 'table;test', two files that exist (got '$evidence')"; continue; fi
      names "$replay" "$table" || say "$path: $replay never reads $table, so nothing replays the model on the shipped code"
      regenerated "$table" "$replay" || say "$path: no make, shell or workflow file regenerates $table from the model, so the table can drift from it" ;;
    kani)
      grep -qF 'kani::proof' "$path" || say "$path holds no Kani harness"
      case "$evidence" in */Cargo.toml|Cargo.toml) ;; *) say "$path: evidence must be the Cargo.toml of the shipped crate (got '$evidence')" ;; esac
      crate=$(dirname "$evidence")
      case "$path" in "$crate"/*) [ -f "$evidence" ] || say "$path: $evidence does not exist" ;; *) [ "$crate" = . ] || say "$path is not inside the crate of $evidence" ;; esac ;;
    tool)
      if has_theorem "$path" "$text"; then say "$path is listed as a tool but holds a theorem: give it a real tie or delete the theorem"; fi ;;
    fixture)
      names "$evidence" "$path" || names "$evidence" "$(dirname "$path")" || say "$path: '$evidence' must exist and name this fixture or its folder" ;;
    condemned)
      [ -n "$evidence" ] || say "$path: a condemned file says why it still exists"
      if ! grep -qE '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' <<< "$runner"; then say "$path: a condemned file names its deadline as YYYY-MM-DD (got '$runner')"
      elif [ "$today" \> "$runner" ]; then say "$path was condemned until $runner and is still here: delete it"; fi
      echo "$path (until $runner)" >> "$condemned" ;;
    *) say "$path: unknown kind '$kind' (source, proves-source, proves-ir, replays, kani, tool, fixture, condemned)"; continue ;;
  esac
  case "$kind" in
    source|proves-source|proves-ir|replays|tool)
      case "$path" in *.lean) if grep -qE "$forbidden" "$text"; then say "$path holds a sorry, admit, native_decide or axiom: $(grep -nE "$forbidden" "$text" | head -1)"; fi ;; esac ;;
  esac
  case "$kind" in
    proves-source|proves-ir|replays|kani)
      has_theorem "$path" "$text" || say "$path proves nothing: it holds no theorem"
      echo "$path" >> "$tied" ;;
  esac
  case "$kind" in
    proves-source|proves-ir|replays|kani|tool)
      problem=$(runner_problem "$runner")
      [ -z "$problem" ] || say "$path: CI never runs it: $problem" ;;
  esac
done < "$entries"

# Claims in documents and hollow assertions in code, as `kind:path:line:text`.
claims='formally[ -]verif|formal verification|formal proof|formally prov|machine[- ]checked|kernel[- ]checked|mechani[sz]ed proof|(^|[^A-Za-z])(proved|proves|proven|theorems?|QED)([^A-Za-z]|$)'
hollow='(assert(_true)?!?|assert\.(ok|isTrue|equal|strictEqual)|assertTrue|XCTAssert(True)?|Assert\.(True|IsTrue|That)|(debug_)?assert!|expectTrue)[[:space:]]*\([[:space:]]*(true|True|1 == 1)[[:space:]]*[,)]'
hollow="$hollow|(assert_eq!|assertEquals?|assert\.(equal|strictEqual|deepEqual)|Assert\.(AreEqual|Equal)|expectEqual|expect)[[:space:]]*\([[:space:]]*(true, *true|false, *false|1, *1)[[:space:]]*[,)]"
hollow="$hollow|expect\((true|1)\)\.(toBe|toEqual|toStrictEqual)\((true|1)\)|expect\(true\)\.toBeTruthy\(|^[[:space:]]*assert True([^A-Za-z0-9_]|\$)"
hits=$work/hits
{
  tracked '*.md' '*.mdx' '*.markdown' '*.html' '*.htm' '*.njk' '*.liquid' '*.astro' '*.rst' '*.adoc' 'llms*.txt' '**/llms*.txt' | LC_ALL=C sort -u | while IFS= read -r doc; do
    if [ -f "$doc" ]; then grep -nHiE -- "$claims" "$doc" || [ $? -eq 1 ]; fi
  done | sed 's/^/claim:/'
  git -c core.quotepath=off grep -InE --untracked -e "$hollow" -- '*.rs' '*.ts' '*.tsx' '*.js' '*.mjs' '*.cs' '*.fs' '*.fsx' '*.py' '*.osp' '*.ospml' '*.swift' '*.kt' '*.java' '*.dart' '*.c' '*.cpp' '*.h' | sed 's/^/hollow:/' || [ $? -eq 1 ]
} > "$hits"
grep -vE '^[[:space:]]*(#|$)' "$allow" > "$work/allow" || true
awk -v tiedfile="$tied" -v allowfile="$work/allow" -v listname="$lists/allow.txt" '
  function trimmed(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); return s }
  function regex(glob,   r, i, c) {
    r = "^"
    for (i = 1; i <= length(glob); i++) { c = substr(glob, i, 1)
      if (c == "*") r = r ".*"; else if (c == "?") r = r "."; else if (index(".+^$(){}|[]\\", c)) r = r "\\" c; else r = r c }
    return r "$"
  }
  BEGIN {
    while ((getline line < tiedfile) > 0) { n = split(line, parts, "/"); proof[parts[n]] = 1 }
    while ((getline line < allowfile) > 0) {
      count++; split(line, f, "|"); glob[count] = regex(trimmed(f[1])); phrase[count] = trimmed(f[2]); raw[count] = line
      if (trimmed(f[3]) == "") { print "allow line gives no reason: " line }
    }
  }
  {
    kind = $0; sub(/:.*/, "", kind); rest = substr($0, length(kind) + 2)
    file = rest; sub(/:.*/, "", file); rest = substr(rest, length(file) + 2); text = rest; sub(/^[0-9]+:/, "", text)
    ok = 0
    if (kind == "claim") for (name in proof) if (index(text, name)) ok = 1
    for (i = 1; i <= count; i++) if (file ~ glob[i] && (phrase[i] == "*" || index(text, phrase[i]))) { ok = 1; used[i] = 1 }
    if (ok) next
    if (kind == "claim") print file ":" substr(rest, 1, 150) " <- claims a proof and names no tied proof file (cite the file, fix the sentence, or explain it in " listname ")"
    else print file ":" substr(rest, 1, 150) " <- hollow assertion: it passes whatever the code does (assert the real value, or explain it in " listname ")"
  }
  END {
    for (i = 1; i <= count; i++) if (!used[i]) { print "allow line matches nothing, remove it: " raw[i] }
  }' "$hits" >> "$fail" || say "the scan of claims and assertions crashed"

if [ -s "$fail" ]; then
  echo "proof-guard: FAILED [PROOF-GUARD]"
  sed 's/^/  /' "$fail"
  exit 1
fi
count() { wc -l < "$1" | tr -d ' '; }
echo "proof-guard: $(count "$tied") proofs tied to shipped code, $(count "$proofs") proof files, $(grep -c "^claim:" "$hits" || true) claim lines checked"
if [ -s "$condemned" ]; then
  echo "proof-guard: $(count "$condemned") condemned files prove nothing about shipped code and must be deleted:"
  sed 's/^/  /' "$condemned"
fi
