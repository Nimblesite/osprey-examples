#!/usr/bin/env bash
# [PROOF-GUARD] The guard fires. Each case builds a small clean repository, plants one fake in it and expects
# proof-guard.sh to fail with the words that name the fake; the clean repository itself must pass.
set -euo pipefail
guard=$(cd "$(dirname "$0")" && pwd)/proof-guard.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
repo=$work/repo
lists=$repo/guard
cases=0
failed=0

put() { mkdir -p "$(dirname "$repo/$1")"; cat > "$repo/$1"; }
fresh() {
  rm -rf "$repo"
  mkdir -p "$repo"
  git -C "$repo" init -q
  put src/Math.lean <<'EOF'
def double (n : Nat) : Nat := n + n
EOF
  put src/app.osp <<'EOF'
// built from Math.lean by the compiler
EOF
  put proofs/MathProofs.lean <<'EOF'
import Math
-- no sorry here
/- nor an axiom
   /- nested: admit -/ native_decide -/
def note : String := "sorry, no axiom here"
theorem double_even (n : Nat) : double n % 2 = 0 := by unfold double; omega
EOF
  put proofs/Model.lean <<'EOF'
@[simp] theorem model_step : 1 + 1 = 2 := rfl
EOF
  put docs/model-table.json <<'EOF'
[{"in": 1, "out": 2}]
EOF
  put tests/model_replay.rs <<'EOF'
const TABLE: &str = include_str!("../docs/model-table.json");
EOF
  put proofs/Bytes.lean <<'EOF'
theorem every_byte : True := trivial
EOF
  put scripts/prove-bytes.sh <<'EOF'
emit-ir src/app.osp > target/Ir.lean && lean proofs/Bytes.lean
EOF
  put proofs/Audit.lean <<'EOF'
def main : IO Unit := IO.println "#print axioms"
EOF
  put crates/core/Cargo.toml <<'EOF'
[package]
name = "core"
EOF
  put crates/core/src/proofs.rs <<'EOF'
#[kani::proof]
fn add_never_overflows() {}
EOF
  put tests/fixtures/sample.lean <<'EOF'
theorem unfinished : False := by sorry
EOF
  put tests/fixture_test.sh <<'EOF'
check tests/fixtures/sample.lean
EOF
  put Makefile <<'EOF'
proofs:
	lean proofs/MathProofs.lean && lean --run proofs/Model.lean | diff - docs/model-table.json
kani:
	cargo kani
EOF
  put .github/workflows/ci.yml <<'EOF'
jobs:
  proofs:
    steps:
      - run: make proofs
      - run: scripts/prove-bytes.sh
      - run: make kani
EOF
  put README.md <<'EOF'
`double` is proved even in `MathProofs.lean`.
Nothing else here is formally verified.
EOF
  put guard/manifest.txt <<'EOF'
# path | kind | evidence | runner
src/Math.lean | source | src/app.osp |
proofs/MathProofs.lean | proves-source | src/Math.lean | make proofs
proofs/Model.lean | replays | docs/model-table.json;tests/model_replay.rs | proofs
proofs/Bytes.lean | proves-ir | scripts/prove-bytes.sh | scripts/prove-bytes.sh
proofs/Audit.lean | tool | prints the axioms each theorem uses | make proofs
crates/core/src/proofs.rs | kani | crates/core/Cargo.toml | make kani
tests/fixtures/sample.lean | fixture | tests/fixture_test.sh |
EOF
  put guard/allow.txt <<'EOF'
# path glob | phrase | reason
README.md | Nothing else here is formally verified | says the opposite of a claim
EOF
}
run() { PROOF_GUARD_ROOT=$repo PROOF_GUARD_CONFIG=$lists PROOF_GUARD_TODAY=2026-12-25 bash "$guard" > "$work/out" 2>&1; }
bad() { failed=$((failed + 1)); echo "FAIL: $1"; sed 's/^/    /' "$work/out"; }
# passes NAME [WORDS]: the guard succeeds, and prints WORDS when given.
passes() {
  cases=$((cases + 1))
  if ! run; then bad "$1: the guard failed on a repository with nothing wrong"; elif [ -n "${2:-}" ] && ! grep -qF -- "$2" "$work/out"; then bad "$1: the guard did not print '$2'"; fi
}
# fails NAME WORDS: the guard fails and its report holds WORDS.
fails() {
  cases=$((cases + 1))
  if run; then bad "$1: the guard passed"; elif ! grep -qF -- "$2" "$work/out"; then bad "$1: the guard failed without saying '$2'"; fi
}
edit() { sed "$2" "$repo/$1" > "$work/edit" && cat "$work/edit" > "$repo/$1"; }
line() { echo "$2" >> "$repo/$1"; }

fresh
passes "a repository whose every proof is tied" "4 proofs tied to shipped code, 7 proof files, 2 claim lines checked"

fresh; put proofs/Lookalike.lean <<'EOF'
def double (n : Nat) : Nat := n + n
theorem double_even (n : Nat) : double n % 2 = 0 := by unfold double; omega
EOF
fails "a new Lean file about a hand-written copy" "proofs/Lookalike.lean is a proof file with no line in guard/manifest.txt"

fresh; put crates/core/src/more.rs <<'EOF'
#[kani::proof]
fn unlisted() {}
EOF
fails "a new Kani harness nobody listed" "crates/core/src/more.rs is a proof file with no line"

fresh; put specs/Queue.smt2 <<'EOF'
(assert (= 1 1))
(check-sat)
EOF
fails "a new SMT file that asserts a tautology" "specs/Queue.smt2 is a proof file with no line"

fresh; edit proofs/MathProofs.lean 's/by unfold double; omega/by sorry/'
fails "sorry in a proof" "proofs/MathProofs.lean holds a sorry, admit, native_decide or axiom"

fresh; edit proofs/MathProofs.lean 's/by unfold double; omega/by admit/'
fails "admit in a proof" "proofs/MathProofs.lean holds a sorry"

fresh; edit proofs/MathProofs.lean 's/by unfold double; omega/by native_decide/'
fails "native_decide in a proof" "proofs/MathProofs.lean holds a sorry"

fresh; line proofs/MathProofs.lean 'axiom double_small (n : Nat) : double n < 3'
fails "an axiom beside the theorems" "proofs/MathProofs.lean holds a sorry, admit, native_decide or axiom"

fresh; line src/Math.lean 'axiom shipped_is_right : True'
fails "an axiom in the shipped source" "src/Math.lean holds a sorry"

fresh; edit proofs/MathProofs.lean 's/^import Math$/def double (n : Nat) : Nat := n + n/'
fails "a proof that copies the code instead of importing it" "proofs/MathProofs.lean does not import src/Math.lean"

fresh; edit guard/manifest.txt 's#proves-source | src/Math.lean#proves-source | proofs/Model.lean#'
fails "a proof whose subject is not shipped source" "'proofs/Model.lean' is not a 'source' line"

fresh; echo '// nothing' > "$repo/src/app.osp"
fails "a source file nothing ships" "'src/app.osp' never uses this file"

fresh; echo 'lean proofs/Other.lean' > "$repo/scripts/prove-bytes.sh"
fails "an IR proof its script never checks" "must exist and name Bytes.lean"

fresh; echo 'const TABLE: &str = "[]";' > "$repo/tests/model_replay.rs"
fails "a model no test replays on the shipped code" "tests/model_replay.rs never reads docs/model-table.json"

fresh; edit Makefile 's# | diff - docs/model-table.json##'
fails "a table nothing regenerates from the model" "regenerates docs/model-table.json"

fresh; edit guard/manifest.txt 's#docs/model-table.json;tests/model_replay.rs#tests/model_replay.rs#'
fails "a model with a test and no table" "evidence must be 'table;test'"

fresh; edit .github/workflows/ci.yml '/make proofs/d'
fails "a proof CI never runs" "proofs/MathProofs.lean: CI never runs it: no workflow names its runner 'make proofs'"

fresh; edit Makefile 's/^proofs:/checks:/'
fails "a runner that is no make target" "its runner 'make proofs' is no make target"

fresh; rm "$repo/scripts/prove-bytes.sh"; edit guard/manifest.txt 's#proves-ir | scripts/prove-bytes.sh | scripts/prove-bytes.sh#proves-ir | Makefile | scripts/prove-bytes.sh#'; line Makefile '# Bytes.lean'
fails "a runner script that does not exist" "its runner 'scripts/prove-bytes.sh' is no file"

fresh; edit guard/manifest.txt 's#| make kani#|#'
fails "a Kani file with no runner" "crates/core/src/proofs.rs: CI never runs it: it names no runner"

fresh; line proofs/Audit.lean 'theorem smuggled : True := trivial'
fails "a theorem hidden in a tool" "proofs/Audit.lean is listed as a tool but holds a theorem"

fresh; echo 'def model_step : Nat := 2' > "$repo/proofs/Model.lean"
fails "a proof file with no theorem" "proofs/Model.lean proves nothing"

fresh; echo 'fn add() {}' > "$repo/crates/core/src/proofs.rs"
fails "a Kani line whose file has no harness" "crates/core/src/proofs.rs holds no Kani harness"

fresh; edit guard/manifest.txt 's#kani | crates/core/Cargo.toml#kani | crates/other/Cargo.toml#'
fails "a Kani harness outside the shipped crate" "crates/core/src/proofs.rs is not inside the crate of crates/other/Cargo.toml"

fresh; rm "$repo/tests/fixture_test.sh"
fails "a fixture no test names" "'tests/fixture_test.sh' must exist and name this fixture"

fresh; line guard/manifest.txt 'proofs/Gone.lean | tool | deleted long ago | make proofs'
fails "a manifest line for a file that is gone" "names proofs/Gone.lean, which is not a tracked file"

fresh; line guard/manifest.txt 'proofs/Audit.lean | tool | twice | make proofs'
fails "a file listed twice" "lists a file twice: proofs/Audit.lean"

fresh; edit guard/manifest.txt 's#proofs/Model.lean | replays#proofs/Model.lean | model#'
fails "an invented kind" "proofs/Model.lean: unknown kind 'model'"

fresh; line README.md 'The parser is formally verified.'
fails "a document that claims a proof nobody wrote" "README.md:3:The parser is formally verified. <- claims a proof and names no tied proof file"

fresh; put site/index.html <<'EOF'
<p>Every route is PROVED correct by Lean.</p>
EOF
fails "a site page that claims a proof" "site/index.html:1:"

fresh; line README.md 'The ledger is machine-checked in Ledger.lean.'
fails "a claim that cites a proof file the manifest does not tie" "README.md:3:"

fresh; line README.md 'Halving is the inverse of doubling: the theorem is in MathProofs.lean.'
passes "a claim that names its tied proof file"

fresh; line README.md 'A red test proves the bug exists.'; line guard/allow.txt 'README.md | A red test proves | about a test, not a proof'
passes "a sentence the allow list explains"

fresh; line guard/allow.txt 'docs/*.md | formally verified | left over from a deleted page'
fails "an allow line that matches nothing" "allow line matches nothing, remove it: docs/*.md"

fresh; line README.md 'A red test proves the bug exists.'; line guard/allow.txt 'README.md | A red test proves |'
fails "an allow line with no reason" "allow line gives no reason"

# hollow NAME FILE LINE: an assertion that passes whatever the code does fails the guard.
hollow() { fresh; mkdir -p "$(dirname "$repo/$2")"; line "$2" "$3"; fails "$1" "$2:1:"; cases=$((cases + 1)); grep -qF 'hollow assertion' "$work/out" || bad "$1: the report does not say hollow assertion"; }
hollow "a Rust test that asserts true" crates/core/src/lib_test.rs '    assert!(true);'
hollow "a Rust test that compares a literal with itself" crates/core/src/lib_test.rs '    assert_eq!(1, 1);'
hollow "a Node test that asserts true" src/ui.test.ts '  assert.ok(true, "it did not crash");'
hollow "a Jest test that expects true to be true" src/ui.test.ts '  expect(true).toBe(true);'
hollow "an Osprey test that expects true to be true" src/app_test.ospml '    _ => expect (true, true)'
hollow "a C# test that asserts true" tests/AppTests.cs '        Assert.True(true);'
hollow "a Python test that asserts True" tests/test_app.py '    assert True'
hollow "a Swift test that asserts true" tests/AppTests.swift '        XCTAssertTrue(true)'

fresh; line crates/core/src/lib_test.rs '    assert!(double(2) == 4); assert_eq!(1, count); assert.ok(trueCount(rows));'
passes "assertions about real values"

fresh; line src/graph.test.ts "  const fixture = 'public void Passes() => Assert.True(true);';"
line guard/allow.txt 'src/graph.test.ts | Assert.True(true) | source text of a fixture project, not this assertion'
passes "a hollow assertion inside a fixture the allow list explains"

fresh; put proofs/Old.lean <<'EOF'
theorem about_a_copy : True := trivial
EOF
line guard/manifest.txt 'proofs/Old.lean | condemned | waiting for the owner to approve the deletion | 2027-01-08'
passes "a condemned file before its deadline" "1 condemned files prove nothing about shipped code"

line README.md 'The queue is proved safe in Old.lean.'
fails "a document that cites a condemned file as a proof" "README.md:3:"

fresh; put proofs/Old.lean <<'EOF'
theorem about_a_copy : True := trivial
EOF
line guard/manifest.txt 'proofs/Old.lean | condemned | waiting for the owner to approve the deletion | 2026-12-24'
fails "a condemned file past its deadline" "proofs/Old.lean was condemned until 2026-12-24 and is still here: delete it"

fresh; put proofs/Old.lean <<'EOF'
theorem about_a_copy : True := trivial
EOF
line guard/manifest.txt 'proofs/Old.lean | condemned | no date | soon'
fails "a condemned file with no deadline" "names its deadline as YYYY-MM-DD"

echo "proof-guard.test: $cases cases, $failed failed"
[ "$failed" -eq 0 ]
