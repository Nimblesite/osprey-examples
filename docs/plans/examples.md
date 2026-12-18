# Osprey Examples

- [ ] [AST-COMPARE-MAP] Drop `OSPREY_GC_HEAP_MB=2048` from `_ast-map` once [osprey#672](https://github.com/Nimblesite/osprey/issues/672) ships fixed: a collection frees live objects in `ast-map.py`. Check: `make ast-map` ends `0 problems` with the default heap.
- [ ] [EXAMPLES-SUITE] Run the Git CMS's API and browser journeys (`src/osprey/examples/cms/tests`) here. They build the editor with osprey's web host script and Osprey Native's editor app, so today they run only by hand; osprey's CI never ran them either. Check: `make test` runs `e2e.mjs` and the Playwright specs.
- [ ] [EXAMPLES-SUITE] Run the graphics scenes in a window and the iPhone app on the simulator on the macOS runner; today they are checked with `--check` for their targets. Check: CI's macOS job draws each scene's first frames and runs the iPhone smoke check.
