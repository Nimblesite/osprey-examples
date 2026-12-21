/- Planted bug mutant: nearest rounds up instead of down. Lean MUST reject. -/
namespace FourFlavorsMutant

def buggyNearest (step value : Nat) : Nat := value + value % step

theorem buggy_nearest_le (step value : Nat) : buggyNearest step value ≤ value := by
  unfold buggyNearest
  omega

end FourFlavorsMutant
