/-
Formal verification of Talon Bank money representation and ledger conservation
(`src/osprey/examples/talon/backend/domain/money.ospml`, `accounts.ospml`,
`store/ledger.ospml`). Kernel-checked without gaps or custom axioms.
-/

namespace TalonLedger

structure Amount where
  cents : Int
deriving DecidableEq, Repr

def fromCents (c : Int) : Amount := { cents := c }
def toCents (a : Amount) : Int := a.cents
def positive (a : Amount) : Bool := decide (toCents a > 0)

inductive Outcome where
  | landed (balance : Nat)
  | refused (why : String)
deriving DecidableEq, Repr

def debit (bal amt : Nat) : Outcome :=
  if amt = 0 then .refused "amount must be positive"
  else if bal < amt then .refused "insufficient funds"
  else .landed (bal - amt)

def transfer (a b amt : Nat) : Option (Nat × Nat) :=
  if amt = 0 then none
  else if a < amt then none
  else some (a - amt, b + amt)

inductive LedgerOp where
  | depositA (amt : Nat)
  | depositB (amt : Nat)
  | debitA (amt : Nat)
  | transferAB (amt : Nat)
  | transferBA (amt : Nat)
deriving DecidableEq, Repr

structure LedgerState where
  a : Nat
  b : Nat
  credited : Nat
  debited : Nat
deriving DecidableEq, Repr

def applyOp (st : LedgerState) (op : LedgerOp) : LedgerState :=
  match op with
  | .depositA amt =>
      if amt > 0 then { st with a := st.a + amt, credited := st.credited + amt } else st
  | .depositB amt =>
      if amt > 0 then { st with b := st.b + amt, credited := st.credited + amt } else st
  | .debitA amt =>
      if amt > 0 ∧ amt ≤ st.a then { st with a := st.a - amt, debited := st.debited + amt } else st
  | .transferAB amt =>
      if amt > 0 ∧ amt ≤ st.a then { st with a := st.a - amt, b := st.b + amt } else st
  | .transferBA amt =>
      if amt > 0 ∧ amt ≤ st.b then { st with a := st.a + amt, b := st.b - amt } else st

def applyTrace (st : LedgerState) (ops : List LedgerOp) : LedgerState :=
  ops.foldl applyOp st

def Conserves (initTotal : Nat) (st : LedgerState) : Prop :=
  st.a + st.b + st.debited = initTotal + st.credited

theorem fromCents_toCents (c : Int) : toCents (fromCents c) = c := rfl

theorem toCents_fromCents (a : Amount) : fromCents (toCents a) = a := by
  cases a; rfl

theorem positive_iff (c : Int) : positive (fromCents c) = true ↔ c > 0 := by
  simp [positive, fromCents, toCents]

theorem debit_overdraft_refused (bal amt : Nat) (hpos : amt > 0) (hover : bal < amt) :
    debit bal amt = .refused "insufficient funds" := by
  have hne : amt ≠ 0 := Nat.ne_of_gt hpos
  simp [debit, hne, hover]

theorem transfer_overdraft_refused (a b amt : Nat) (hpos : amt > 0) (hover : a < amt) :
    transfer a b amt = none := by
  have hne : amt ≠ 0 := Nat.ne_of_gt hpos
  simp [transfer, hne, hover]

theorem transfer_conserves_money (a b amt a' b' : Nat)
    (h : transfer a b amt = some (a', b')) :
    a' + b' = a + b := by
  unfold transfer at h
  split at h
  · cases h
  · split at h
    · cases h
    · injection h with hpair
      injection hpair with ha hb
      omega

theorem applyOp_conserves_money (initTotal : Nat) (st : LedgerState) (op : LedgerOp)
    (h : Conserves initTotal st) :
    Conserves initTotal (applyOp st op) := by
  unfold Conserves at *
  cases st with
  | mk a b credited debited =>
      simp only [] at h
      cases op with
      | depositA amt => simp only [applyOp]; split <;> simp only [] <;> omega
      | depositB amt => simp only [applyOp]; split <;> simp only [] <;> omega
      | debitA amt => simp only [applyOp]; split <;> simp only [] <;> omega
      | transferAB amt => simp only [applyOp]; split <;> simp only [] <;> omega
      | transferBA amt => simp only [applyOp]; split <;> simp only [] <;> omega

theorem applyTrace_conserves_money (initTotal : Nat) (st : LedgerState) (ops : List LedgerOp)
    (h : Conserves initTotal st) :
    Conserves initTotal (applyTrace st ops) := by
  induction ops generalizing st with
  | nil => exact h
  | cons op rest ih =>
      exact ih (applyOp st op) (applyOp_conserves_money initTotal st op h)

#print axioms fromCents_toCents
#print axioms toCents_fromCents
#print axioms positive_iff
#print axioms debit_overdraft_refused
#print axioms transfer_overdraft_refused
#print axioms transfer_conserves_money
#print axioms applyOp_conserves_money
#print axioms applyTrace_conserves_money

#eval IO.println s!"ORACLE talon:pos(-5)={positive (fromCents (-5))}"
#eval IO.println s!"ORACLE talon:pos(0)={positive (fromCents 0)}"
#eval IO.println s!"ORACLE talon:pos(1)={positive (fromCents 1)}"
#eval IO.println s!"ORACLE talon:pos(5000)={positive (fromCents 5000)}"
#eval IO.println s!"ORACLE talon:cents(-100)={toCents (fromCents (-100))}"
#eval IO.println s!"ORACLE talon:cents(246240)={toCents (fromCents 246240)}"

end TalonLedger
