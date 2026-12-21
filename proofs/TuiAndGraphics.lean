/-
Formal verification of TUI navigation & viewport visibility invariants
(`src/osprey/examples/tui/browser.osp`, `src/osprey/examples/statefulhttp/client/board.osp`)
and fixed-point trigonometry bounds (`src/osprey/examples/graphics/base/math.osp`).
Kernel-checked without gaps or custom axioms.
-/

namespace TuiAndGraphics

-- ── TUI cursor & 22-row viewport invariants ────────────────────────────────

def moveUp (sel : Nat) : Nat := if sel > 0 then sel - 1 else sel
def moveDown (sel n : Nat) : Nat := if sel + 1 < n then sel + 1 else sel
def clamp (x : Int) (hi : Nat) : Nat :=
  let upper : Int := max 0 ((hi : Int) - 1)
  (max 0 (min x upper)).toNat

def winStart (sel n : Nat) : Nat :=
  if n < 23 then 0
  else if sel < 11 then 0
  else min (sel - 11) (n - 22)

theorem moveUp_bounds (sel n : Nat) (h : sel < n) :
    moveUp sel < n ∧ moveUp sel ≤ sel := by
  unfold moveUp
  split <;> omega

theorem moveDown_bounds (sel n : Nat) (h : sel < n) :
    sel ≤ moveDown sel n ∧ moveDown sel n < n := by
  unfold moveDown
  split <;> omega

theorem clamp_zero (x : Int) : clamp x 0 = 0 := by
  unfold clamp
  dsimp only
  omega

theorem clamp_bounds (x : Int) (hi : Nat) (hhi : hi > 0) :
    clamp x hi < hi := by
  unfold clamp
  dsimp only
  omega

theorem winStart_viewport_visible (sel n : Nat) (h : sel < n) :
    winStart sel n ≤ sel ∧ sel < min (winStart sel n + 22) n := by
  unfold winStart
  split
  · omega
  · split <;> omega

-- ── Graphics fixed-point trigonometry range bounds (base.osp) ──────────────

def unit : Int := 4096
def halfTurn : Int := 2048

def wrapTurn (a : Int) : Int :=
  let m := a.tmod unit
  if m < 0 then m + unit else m

def sinArc (u : Int) : Int :=
  (u * (halfTurn - u)) / 256

def fsin (a : Int) : Int :=
  let u := wrapTurn a
  if u < halfTurn then sinArc u
  else -(sinArc (u - halfTurn))

theorem wrapTurn_bounds (a : Int) :
    0 ≤ wrapTurn a ∧ wrapTurn a < 4096 := by
  unfold wrapTurn unit
  dsimp only
  have h2 : a.tmod 4096 < 4096 := Int.tmod_lt_of_pos a (by decide)
  have hneg : (-a).tmod 4096 < 4096 := Int.tmod_lt_of_pos (-a) (by decide)
  have hsym : (-a).tmod 4096 = -(a.tmod 4096) := Int.neg_tmod a 4096
  have h1 : -4096 < a.tmod 4096 := by omega
  split <;> omega

theorem sinArc_bounds (u : Int) (h0 : 0 ≤ u) (h1 : u ≤ 2048) :
    0 ≤ sinArc u ∧ sinArc u ≤ 4096 := by
  unfold sinArc halfTurn
  have hnonneg : 0 ≤ u * (2048 - u) := Int.mul_nonneg h0 (by omega)
  have hsq : 0 ≤ (u - 1024) * (u - 1024) := by
    by_cases hc : 0 ≤ u - 1024
    · exact Int.mul_nonneg hc hc
    · exact Int.mul_nonneg_of_nonpos_of_nonpos (by omega) (by omega)
  have hexpand : u * (2048 - u) + (u - 1024) * (u - 1024) = 1048576 := by
    have : (u - 1024) * (u - 1024) = u * u - 2048 * u + 1048576 := by
      rw [Int.sub_mul, Int.mul_sub, Int.mul_sub]
      omega
    have : u * (2048 - u) = 2048 * u - u * u := by
      rw [Int.mul_sub]
      omega
    omega
  have hmax : u * (2048 - u) ≤ 1048576 := by omega
  omega

theorem fsin_bounds (a : Int) :
    -4096 ≤ fsin a ∧ fsin a ≤ 4096 := by
  unfold fsin halfTurn
  dsimp only
  have hw := wrapTurn_bounds a
  split
  · have hs := sinArc_bounds (wrapTurn a) hw.1 (by omega)
    omega
  · have hs := sinArc_bounds (wrapTurn a - 2048) (by omega) (by omega)
    omega

#print axioms moveUp_bounds
#print axioms moveDown_bounds
#print axioms clamp_zero
#print axioms clamp_bounds
#print axioms winStart_viewport_visible
#print axioms wrapTurn_bounds
#print axioms sinArc_bounds
#print axioms fsin_bounds

#eval for (sel, n) in [(0, 1), (0, 10), (5, 35), (11, 35), (20, 35), (34, 35)] do
  IO.println s!"ORACLE tui:winStart({sel},{n})={winStart sel n}"
#eval for (sel, n) in [(0, 5), (2, 5), (4, 5)] do
  IO.println s!"ORACLE tui:move({sel},{n})={moveUp sel},{moveDown sel n}"
#eval for (x, hi) in [(-5, 0), (3, 0), (-2, 4), (0, 4), (2, 4), (9, 4)] do
  IO.println s!"ORACLE board:clamp({x},{hi})={clamp x hi}"
#eval for a in [-5000, -2048, -1, 0, 512, 1024, 2048, 3072, 4095, 4096, 9999] do
  IO.println s!"ORACLE gfx:trig({a})={wrapTurn a},{fsin a}"

end TuiAndGraphics
