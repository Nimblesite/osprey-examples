# Formal verification proofs (`[EXAMPLES-PROOFS]`)

Machine-checked Lean 4.25.0 proofs for the pure domain and security boundaries
of the Osprey examples, each paired with a planted-bug mutant Lean must reject
and a byte-for-byte differential conformance oracle (`oracle/`) checked against
the real compiled Osprey modules under GC and ARC.

```sh
scripts/verify-proofs.sh
```

| Proof module | Example verified | Theorems proved | Planted-bug mutant |
| --- | --- | --- | --- |
| [`TalonLedger.lean`](TalonLedger.lean) | [`talon/backend`](../src/osprey/examples/talon/backend) | `fromCents`/`toCents` bijection, `positive` sign, overdraft refusal, single-step & arbitrary-trace conservation of money | [`TalonLedgerBrokenTransfer.lean`](mutants/TalonLedgerBrokenTransfer.lean) |
| [`CmsPaths.lean`](CmsPaths.lean) | [`cms`](../src/osprey/examples/cms) | `[CMS-PATH-SAFE]` 200-byte length cap, shell-metacharacter exclusion, no `.`/`..`/hidden segments, root containment | [`CmsPathsAllowDollar.lean`](mutants/CmsPathsAllowDollar.lean) |
| [`FourFlavorsPricing.lean`](FourFlavorsPricing.lean) | [`projects/four_flavors`](../src/osprey/examples/projects/four_flavors) | `nearest` divisibility, upper bound, gap `< step`, idempotence; `price` multiple of 5, monotonicity, `price 7 = 770` | [`FourFlavorsRoundUp.lean`](mutants/FourFlavorsRoundUp.lean) |
| [`CleanArchDomain.lean`](CleanArchDomain.lean) | [`cleanarch_todo`](../src/osprey/examples/cleanarch_todo) | `order` reflexivity/antisymmetry/transitivity, `priorityFrom`/`priorityLevel` bijection, `slice` bounds & membership, `colourFrom` soundness | [`CleanArchBadPriority.lean`](mutants/CleanArchBadPriority.lean) |
| [`TuiAndGraphics.lean`](TuiAndGraphics.lean) | [`tui`](../src/osprey/examples/tui), [`statefulhttp`](../src/osprey/examples/statefulhttp), [`graphics`](../src/osprey/examples/graphics) | `moveUp`/`moveDown`/`clamp` bounds, 22-row `winStart` viewport visibility, fixed-point `wrapTurn ∈ [0, 4096)` & `fsin ∈ [-4096, 4096]` | [`TuiWinStartOffByOne.lean`](mutants/TuiWinStartOffByOne.lean) |

Every proof runs with zero `sorry`, zero `admit`, zero `native_decide`, zero warnings,
and a per-theorem `#print axioms` audit allowing only Lean's standard kernel axioms
(`propext`, `Classical.choice`, `Quot.sound`). Floors (`proofs`, `mutants_rejected`,
`oracle_rows`) live in [`coverage-thresholds.json`](../coverage-thresholds.json) and ratchet monotonically.
