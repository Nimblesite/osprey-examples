/- Planted bug mutant: winStart shifts past sel by +1. Lean MUST reject. -/
namespace TuiMutant

def buggyWinStart (sel n : Nat) : Nat :=
  (if n < 23 then 0 else if sel < 11 then 0 else min (sel - 11) (n - 22)) + 1

theorem buggy_visible (sel n : Nat) (h : sel < n) : buggyWinStart sel n ≤ sel := by
  unfold buggyWinStart
  split <;> try split <;> omega

end TuiMutant
