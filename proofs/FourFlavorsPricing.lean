/-
Formal verification of Four Flavors pricing pipeline
(`src/osprey/examples/projects/four_flavors/src/{units.osp,tax.py,rounding.ospml,pricing.ts}`).
Kernel-checked without gaps or custom axioms.
-/

namespace FourFlavorsPricing

def cents (dollars : Nat) : Nat := dollars * 100
def withTax (amount : Nat) : Nat := amount + amount / 10
def nearest (step value : Nat) : Nat := value - value % step
def price (dollars : Nat) : Nat := nearest 5 (withTax (cents dollars))

theorem nearest_dvd (step value : Nat) : step ∣ nearest step value := by
  unfold nearest
  refine ⟨value / step, ?_⟩
  have h := Nat.div_add_mod value step
  omega

theorem nearest_le (step value : Nat) : nearest step value ≤ value := by
  exact Nat.sub_le value (value % step)

theorem nearest_gap_lt (step value : Nat) (hstep : step > 0) :
    value - nearest step value < step := by
  unfold nearest
  have hmod : value % step < step := Nat.mod_lt value hstep
  have hle : value % step ≤ value := Nat.mod_le value step
  omega

theorem nearest_idempotent (step value : Nat) :
    nearest step (nearest step value) = nearest step value := by
  have hdvd : step ∣ nearest step value := nearest_dvd step value
  have hmod : nearest step value % step = 0 := Nat.mod_eq_zero_of_dvd hdvd
  change nearest step value - nearest step value % step = nearest step value
  rw [hmod]
  omega

theorem price_dvd_five (d : Nat) : 5 ∣ price d :=
  nearest_dvd 5 (withTax (cents d))

theorem price_zero : price 0 = 0 := rfl

theorem price_seven : price 7 = 770 := rfl

theorem price_exact (d : Nat) : price d = d * 110 := by
  unfold price nearest withTax cents
  have hdiv : d * 100 / 10 = d * 10 := by omega
  have hmod : (d * 100 + d * 10) % 5 = 0 := by omega
  omega

theorem price_monotone (d₁ d₂ : Nat) (h : d₁ ≤ d₂) : price d₁ ≤ price d₂ := by
  rw [price_exact, price_exact]
  exact Nat.mul_le_mul_right 110 h

#print axioms nearest_dvd
#print axioms nearest_le
#print axioms nearest_gap_lt
#print axioms nearest_idempotent
#print axioms price_dvd_five
#print axioms price_zero
#print axioms price_seven
#print axioms price_exact
#print axioms price_monotone

#eval for d in [0, 1, 7, 10, 42, 999] do
  IO.println s!"ORACLE four_flavors:price({d})={price d}"
#eval for (s, v) in [(5, 0), (5, 774), (10, 129), (7, 50)] do
  IO.println s!"ORACLE four_flavors:nearest({s},{v})={nearest s v}"

end FourFlavorsPricing
