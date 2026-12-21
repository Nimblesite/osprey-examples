/- Planted bug mutant: allowlist accidentally permits `$`. Lean MUST reject. -/
namespace CmsPathsMutant

def buggySafeChar (c : Char) : Bool :=
  ('A' ≤ c && c ≤ 'Z') || ('a' ≤ c && c ≤ 'z') || ('0' ≤ c && c ≤ '9') ||
  c == '.' || c == '_' || c == '-' || c == '/' || c == '$'

theorem buggy_no_dollar (c : Char) (h : buggySafeChar c = true) : c ≠ '$' := by
  intro heq
  rw [heq] at h
  simp [buggySafeChar] at h

end CmsPathsMutant
