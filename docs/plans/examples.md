# Osprey Examples

- [ ] [REPO-DUPLICATION] Refactor repeated example and test code. Keep all existing scenarios and goldens.
- [ ] [REPO-DUPLICATION] Verify the CI and editor Deslop versions both measure at most 2.9%, then ratchet the lint threshold.
- [ ] [EXAMPLES-SUITE] Run lint and all example checks after the duplication refactor.
- [ ] [AST-COMPARE-MAP] Drop `OSPREY_GC_HEAP_MB=2048` from `_ast-map` once [osprey#672](https://github.com/Nimblesite/osprey/issues/672) ships fixed: a collection frees live objects in `ast-map.py`. Check: `make _ast-map` ends `0 problems` with the default heap.
- [x] [EXAMPLES-SUITE] Run the Git CMS's API journey (`e2e.mjs`) in `make test`, serving `tests/editor-shell/`. It found [osprey#679](https://github.com/Nimblesite/osprey/issues/679): on v0.44.1 a kept-alive server's handlers read module constants as empty, so it stays red here until a release ships the fix.
- [ ] [EXAMPLES-SUITE] Run the Git CMS's browser journeys (the Playwright specs in `src/osprey/examples/cms/tests`). They build the editor with osprey's web host script and Osprey Native's editor app, and that build runs only inside a Native workspace (its web build calls Native's vscode-extension ABI script), so Osprey Native's CI must own them ([REPO-SPLIT-NATIVE-APPS]); today they run only by hand and osprey's CI never ran them either. Check: the Playwright specs run in Osprey Native's CI or here.
- [ ] [EXAMPLES-SUITE] Run the graphics scenes in a window and the iPhone app on the simulator on the macOS runner; today they are checked with `--check` for their targets. Check: CI's macOS job draws each scene's first frames and runs the iPhone smoke check.
- [ ] [EXAMPLES-SUITE] Verify the VS Code Test Explorer fix for [osprey#680](https://github.com/Nimblesite/osprey/issues/680) with the released extension. Talon has 15 project tests and Clean Architecture has 104. The three Talon helpers must not appear as runnable suites.
