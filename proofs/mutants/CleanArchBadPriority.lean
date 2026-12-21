/- Planted bug mutant: priorityFrom swaps levelMedium and levelHigh. Lean MUST reject. -/
namespace CleanArchMutant

inductive Priority where
  | levelNone | levelLow | levelMedium | levelHigh

def buggyPriorityFrom (level : Int) : Priority :=
  if level == 1 then .levelLow
  else if level == 2 then .levelHigh
  else if level == 3 then .levelMedium
  else .levelNone

def priorityLevel : Priority → Int
  | .levelNone => 0 | .levelLow => 1 | .levelMedium => 2 | .levelHigh => 3

theorem buggy_roundtrip (p : Priority) : buggyPriorityFrom (priorityLevel p) = p := by
  cases p <;> rfl

end CleanArchMutant
