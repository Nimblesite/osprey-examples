# One project, four syntax flavors

A **syntax flavor** is a way to write Osprey. This project imports between all four: the entry and `Pricing` are TypeScript flavor, and `Pricing` imports `Units` (Default, [`units.osp`](src/units.osp)), `Rounding` (ML, [`rounding.ospml`](src/rounding.ospml)) and `Tax` (Python flavor, [`tax.py`](src/tax.py)). Every file declares the same namespace, `shop`, so a TypeScript relative import such as `import { cents } from "./units";` names module `Units` of that namespace, whatever flavor the module is written in.

```sh
osprey src/osprey/examples/projects/four_flavors --run
```

prints `price=770`: seven dollars in cents, with ten percent tax, rounded down to a multiple of five. The entry installs an `Arith` handler for the remainder and integer division the other modules perform.

```sh
make test ONLY=projects
osprey test src/osprey/examples/projects/four_flavors/test
```

`make test ONLY=projects` checks the golden under GC, ARC and compile-time ownership (`--memory=ownership`), and runs the `@osprey/prop` property suite (`test/`) verifying divisibility, bounds, idempotence and monotonicity. [`proofs/FourFlavorsPricing.lean`](../../../../../proofs/FourFlavorsPricing.lean) proves the same properties in Lean 4 with a byte-for-byte conformance oracle ([FLAVOR-TS-INTEROP](https://github.com/Nimblesite/osprey/blob/main/docs/specs/language/0054-TypeScriptFlavorSyntax.md)).

## Ranges the compiler checks, in every flavor

All four modules opt in to [`@osprey/bounded`](https://www.ospreylang.dev/docs/guarantees/) with `types=bounded`, and each states the range it accepts in its own flavor's comment syntax:

| Module | Flavor | Promise |
| --- | --- | --- |
| `Units::cents` | Default | `dollars` in `0..10000000`, result in `0..1000000000` |
| `Tax::with_tax` | Python | `amount` in `0..1000000000`, result in `0..1100000000` |
| `Rounding::nearest` | ML | `step` in `1..1000000`, `value` in `0..1100000000` |
| `Pricing::price` | TypeScript | `dollars` in `0..10000000` |

The Lean proofs are over natural numbers with a positive step. These ranges are that assumption, and the compiler refuses any call it cannot prove inside them, in whatever flavor the caller is written. `price` compiles because `cents` promises a result that `with_tax` accepts, and `with_tax` promises one that `nearest` accepts. A caller with a value it has not checked narrows it first, as [`test/checked.osp`](test/checked.osp) does for the test suite and the Lean oracle:

```osprey
export fn price(d) = match d >= 0 && d <= 10000000 {
    true => try Pricing::price(d) ?: -1
    false => -1
}
```

`make test ONLY=projects` plants six bugs and requires each to fail to compile with its own diagnostic ([EXAMPLES-BOUNDED](../../../../../docs/specs/examples.md)): a zero rounding step, a negative price, tax applied before the cents conversion, a result promise that is too narrow, a price with no range, and an input range wider than the result promise covers.

Interval arithmetic cannot show `value - value % step` is at least zero, so `nearest` and `price` promise no result range: Lean proves those results instead.
