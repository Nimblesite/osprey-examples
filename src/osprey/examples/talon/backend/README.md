# Talon Bank server

The server behind [Talon Bank](https://github.com/Nimblesite/osprey-native/blob/main/src/osprey/examples/talon/README.md), whose app is in Osprey Native. It keeps the ledger in SQLite behind effect handlers and answers the JSON API. The compiler, formatter and language server test against it.

```bash
make test ONLY=talon                              # 18 tests, 7 doctests and byte-exact golden under GC and ARC
osprey src/osprey/examples/talon/backend --run    # serves the API at http://127.0.0.1:18790
osprey test src/osprey/examples/talon/backend/test
```

[`main.ospml`](main.ospml) picks the storage, audit and request-counting handlers once, at the application root; [`store/`](store) holds them. [`test/properties.test.ospml`](test/properties.test.ospml) verifies money formatting, JSON escaping and stateful ledger money conservation with `@osprey/prop`, and [`proofs/TalonLedger.lean`](../../../../../proofs/TalonLedger.lean) proves overdraft refusal and arbitrary-trace conservation of money in Lean 4.
