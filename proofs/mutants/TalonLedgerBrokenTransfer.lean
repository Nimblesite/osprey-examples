/- Planted bug mutant: transferAB forgets to debit sender `a`. Lean MUST reject. -/
namespace TalonLedgerMutant

structure LedgerState where
  a : Nat
  b : Nat
  credited : Nat
  debited : Nat

def buggyTransferAB (st : LedgerState) (amt : Nat) : LedgerState :=
  if amt > 0 ∧ amt ≤ st.a then { st with b := st.b + amt } else st

theorem buggy_conserves_money (initTotal : Nat) (st : LedgerState) (amt : Nat)
    (h : st.a + st.b + st.debited = initTotal + st.credited) :
    (buggyTransferAB st amt).a + (buggyTransferAB st amt).b + (buggyTransferAB st amt).debited =
      initTotal + (buggyTransferAB st amt).credited := by
  unfold buggyTransferAB
  split <;> omega

end TalonLedgerMutant
