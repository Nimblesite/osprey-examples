/-
Formal verification of Clean Architecture Todo domain invariants
(`src/osprey/examples/cleanarch_todo/src/todo_domain.osp`).
Kernel-checked without gaps or custom axioms.
-/

namespace CleanArchDomain

def order (a b : Int) : Int :=
  if a < b then -1 else if a > b then 1 else 0

inductive Priority where
  | levelNone
  | levelLow
  | levelMedium
  | levelHigh
deriving DecidableEq, Repr

def priorityFrom (level : Int) : Priority :=
  if level == 1 then .levelLow
  else if level == 2 then .levelMedium
  else if level == 3 then .levelHigh
  else .levelNone

def priorityLevel : Priority → Int
  | .levelNone => 0
  | .levelLow => 1
  | .levelMedium => 2
  | .levelHigh => 3

def slice (rows : List α) (start stop : Nat) : List α :=
  (rows.drop start).take (stop - start)

def colourFrom (supported : List String) (code : String) : Option String :=
  if supported.contains code then some code else none

theorem order_refl (a : Int) : order a a = 0 := by
  simp [order]

theorem order_antisym (a b : Int) : order a b = -(order b a) := by
  unfold order
  by_cases h1 : a < b <;> by_cases h2 : b < a <;> simp [h1, h2] <;> omega

theorem order_trans_le (a b c : Int)
    (hab : order a b ≤ 0) (hbc : order b c ≤ 0) :
    order a c ≤ 0 := by
  unfold order at *
  by_cases h1 : a < b <;> by_cases h2 : b < c <;> by_cases h3 : a < c <;>
    by_cases h4 : a > b <;> by_cases h5 : b > c <;> by_cases h6 : a > c <;>
    simp [h1, h2, h3, h4, h5, h6] at hab hbc ⊢ <;> omega

theorem priority_roundtrip (p : Priority) : priorityFrom (priorityLevel p) = p := by
  cases p <;> rfl

theorem priority_level_from_valid (n : Int) (h0 : 0 ≤ n) (h3 : n ≤ 3) :
    priorityLevel (priorityFrom n) = n := by
  have : n = 0 ∨ n = 1 ∨ n = 2 ∨ n = 3 := by omega
  rcases this with rfl | rfl | rfl | rfl <;> rfl

theorem priority_level_bounds (p : Priority) :
    0 ≤ priorityLevel p ∧ priorityLevel p ≤ 3 := by
  cases p <;> decide

theorem slice_length_le (rows : List α) (start stop : Nat) :
    (slice rows start stop).length ≤ rows.length := by
  unfold slice
  simp only [List.length_take, List.length_drop]
  omega

theorem slice_mem (rows : List α) (start stop : Nat) (x : α)
    (h : x ∈ slice rows start stop) : x ∈ rows := by
  unfold slice at h
  exact List.mem_of_mem_drop (List.mem_of_mem_take h)

theorem colourFrom_some_iff (supported : List String) (c : String) :
    colourFrom supported c = some c ↔ c ∈ supported := by
  unfold colourFrom
  cases h : supported.contains c with
  | true =>
      have hm : c ∈ supported := List.contains_iff_mem.mp h
      simp [hm]
  | false =>
      have hm : c ∉ supported := fun hc => by
        have ht : supported.contains c = true := List.contains_iff_mem.mpr hc
        rw [ht] at h
        cases h
      simp [hm]

#print axioms order_refl
#print axioms order_antisym
#print axioms order_trans_le
#print axioms priority_roundtrip
#print axioms priority_level_from_valid
#print axioms priority_level_bounds
#print axioms slice_length_le
#print axioms slice_mem
#print axioms colourFrom_some_iff

#eval for (a, b) in [(-5, 3), (3, -5), (7, 7), (0, 1)] do
  IO.println s!"ORACLE cleanarch:order({a},{b})={order a b}"
#eval for n in [-1, 0, 1, 2, 3, 4, 99] do
  IO.println s!"ORACLE cleanarch:prio({n})={priorityLevel (priorityFrom n)}"

end CleanArchDomain
