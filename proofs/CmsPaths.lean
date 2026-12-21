/-
Formal verification of Git CMS path safety boundary `[CMS-PATH-SAFE]`
(`src/osprey/examples/cms/src/paths.ts`). Kernel-checked without gaps or custom axioms.
-/

namespace CmsPaths

def isAsciiUpper (c : Char) : Bool := 'A' ≤ c && c ≤ 'Z'
def isAsciiLower (c : Char) : Bool := 'a' ≤ c && c ≤ 'z'
def isAsciiDigit (c : Char) : Bool := '0' ≤ c && c ≤ '9'

/-- Exact character allowlist of `SAFE_BYTES` in `src/osprey/examples/cms/src/paths.ts`. -/
def safeChar (c : Char) : Bool :=
  isAsciiUpper c || isAsciiLower c || isAsciiDigit c ||
  c == '.' || c == '_' || c == '-' || c == '/'

def allSafe (cs : List Char) : Bool := cs.all safeChar

def visibleSegment (seg : List Char) : Bool :=
  match seg with
  | [] => false
  | c :: _ => c != '.'

def splitSlashAux (acc : List Char) : List Char → List (List Char)
  | [] => [acc.reverse]
  | c :: cs =>
      if c == '/' then acc.reverse :: splitSlashAux [] cs
      else splitSlashAux (c :: acc) cs

def splitSlash (cs : List Char) : List (List Char) := splitSlashAux [] cs

def safePath (roots : List (List Char)) (path : List Char) : Bool :=
  let segs := splitSlash path
  decide (path.length ≤ 200) &&
  allSafe path &&
  decide (segs.length > 1) &&
  segs.all visibleSegment &&
  match segs with
  | r :: _ => roots.contains r
  | [] => false

def isShellMeta (c : Char) : Bool :=
  c == '\'' || c == '"' || c == '`' || c == '$' || c == ';' ||
  c == '|' || c == '&' || c == ' ' || c == '\n' || c == Char.ofNat 0

theorem safeChar_not_shell_meta (c : Char) (h : safeChar c = true) :
    isShellMeta c = false := by
  cases hmeta : isShellMeta c with
  | false => rfl
  | true =>
      have : False := by
        simp only [isShellMeta, Bool.or_eq_true, beq_iff_eq] at hmeta
        rcases hmeta with (((((((((rfl | rfl) | rfl) | rfl) | rfl) | rfl) | rfl) | rfl) | rfl) | rfl) <;>
          simp [safeChar, isAsciiUpper, isAsciiLower, isAsciiDigit] at h
      exact False.elim this

theorem safePath_bounded_length (roots : List (List Char)) (p : List Char)
    (h : safePath roots p = true) :
    p.length ≤ 200 := by
  simp only [safePath, Bool.and_eq_true, decide_eq_true_eq] at h
  exact h.1.1.1.1

theorem safePath_no_shell_meta (roots : List (List Char)) (p : List Char)
    (h : safePath roots p = true) :
    ∀ c ∈ p, isShellMeta c = false := by
  simp only [safePath, Bool.and_eq_true, allSafe, List.all_eq_true] at h
  intro c hc
  exact safeChar_not_shell_meta c (h.1.1.1.2 c hc)

theorem visibleSegment_not_dot_or_empty (seg : List Char) (h : visibleSegment seg = true) :
    seg ≠ [] ∧ seg ≠ ['.'] ∧ seg ≠ ['.', '.'] ∧ seg.head? ≠ some '.' := by
  cases seg with
  | nil => simp [visibleSegment] at h
  | cons c rest =>
      simp only [visibleSegment, bne_iff_ne, ne_eq] at h
      refine ⟨by simp, ?_, ?_, ?_⟩
      · intro heq; injection heq with hc _; exact h hc
      · intro heq; injection heq with hc _; exact h hc
      · simp [h]

theorem safePath_no_hidden_or_traversal (roots : List (List Char)) (p : List Char)
    (h : safePath roots p = true) :
    ∀ seg ∈ splitSlash p, seg ≠ [] ∧ seg ≠ ['.'] ∧ seg ≠ ['.', '.'] ∧ seg.head? ≠ some '.' := by
  simp only [safePath, Bool.and_eq_true, List.all_eq_true] at h
  intro seg hseg
  exact visibleSegment_not_dot_or_empty seg (h.1.2 seg hseg)

theorem safePath_contained_in_roots (roots : List (List Char)) (p : List Char)
    (h : safePath roots p = true) :
    ∃ r rest, splitSlash p = r :: rest ∧ rest ≠ [] ∧ r ∈ roots := by
  simp only [safePath, Bool.and_eq_true, decide_eq_true_eq] at h
  cases hsegs : splitSlash p with
  | nil =>
      rw [hsegs] at h
      simp at h
  | cons r rest =>
      rw [hsegs] at h
      have hlen : (r :: rest).length > 1 := h.1.1.2
      have hmem : r ∈ roots := List.contains_iff_mem.mp h.2
      have hne : rest ≠ [] := by
        intro hnil
        rw [hnil] at hlen
        simp at hlen
      exact ⟨r, rest, rfl, hne, hmem⟩

#print axioms safeChar_not_shell_meta
#print axioms safePath_bounded_length
#print axioms safePath_no_shell_meta
#print axioms visibleSegment_not_dot_or_empty
#print axioms safePath_no_hidden_or_traversal
#print axioms safePath_contained_in_roots

private def cmsRoots : List (List Char) := ["content".toList, "media".toList]
private def cmsVectors : List String := [
  "content/index.md", "content/blog/post-1.md", "media/hero_2.png",
  "", "content", "content/", "/content/a.md", "other/a.md",
  "content/../secret.md", "content/.git/config", "content/.hidden.md",
  "content//double.md", "content/a b.md", "content/$(id).md", "content/a;rm.md"
]
#eval for p in cmsVectors do
  IO.println s!"ORACLE cms:safe({p})={safePath cmsRoots p.toList}"

end CmsPaths
