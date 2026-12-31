# Osprey Examples builds from this checkout alone, with released tools only [REPO-SPLIT]:
# the compiler at scripts/osprey-version and the registry packages scripts/packages/osprey.lock pins.
ifeq ($(OS),Windows_NT)
  RM = powershell.exe -NoProfile -Command "Remove-Item -Recurse -Force -ErrorAction SilentlyContinue"
  MKDIR = powershell.exe -NoProfile -Command "New-Item -ItemType Directory -Force"
else
  RM = rm -rf
  MKDIR = mkdir -p
endif

.DEFAULT_GOAL := build
_compiler = $(shell scripts/osprey-compiler.sh)
_osprey = $(or $(OSPREY),$(COMPILER),$(_compiler))
# Osprey's AST at the released tag. The osprey canary passes its own checkout's ast.td instead [EXAMPLES-CANARY].
OSPREY_AST ?=
_ast_map := src/osprey/examples/ast_map
_laid := src/osprey/packages/bounded src/osprey/packages/express src/osprey/packages/json src/osprey/packages/prop src/osprey/packages/.lock

# Standard Targets ([MAKE-TARGETS])
.PHONY: setup build lint test ci clean

## setup: Fetch Git LFS files (when present), lay locked registry packages and verify the pinned compiler.
setup:
	@if git rev-parse --is-inside-work-tree >/dev/null 2>&1 && [ -n "$$(git lfs ls-files 2>/dev/null)" ]; then \
		git lfs install --local --skip-repo && \
		git -c core.hooksPath=/dev/null lfs fetch && \
		git -c core.hooksPath=/dev/null lfs checkout; \
	fi
	scripts/osprey-packages.sh
	"$(_osprey)" --version

## build: Phase 1 — compile every example under GC and ARC, pre-build test suites and check host targets. ONLY="handlers talon" narrows it.
build: setup
	scripts/test.sh --build "$(_osprey)" $(ONLY)

## lint: Phase 1 — fastest first: flavors, links, Deslop, shell, workflows, 3-phase CI contracts and Rust clippy.
lint: setup
	OSPREY="$(_osprey)" scripts/lint.sh

## test: Phase 2 + 3 — fail-fast checks, goldens, E2E journeys and coverage gate under GC, ARC and ownership. ONLY="handlers talon" narrows it.
test: setup
	$(RM) target/coverage
	FAIL_FAST=1 OSPREY_COVERAGE_DIR="$(abspath target/coverage)" scripts/test.sh "$(_osprey)" $(ONLY)
	$(if $(ONLY),,$(MAKE) _coverage_check)

## ci: Local simulation of all three CI phases: lint, build, cached tests with coverage, then coverage gate.
ci: lint build
	$(MAKE) _test_cached
	$(MAKE) _coverage_check

## clean: Remove build output, caches under target/ and laid registry packages.
clean:
	$(RM) target $(_laid)

# Private Maintainer Helpers (underscore-prefixed, kept out of .PHONY per [MAKE-TIGHT])
_test_cached:
	$(RM) target/coverage
	FAIL_FAST=1 OSPREY_COVERAGE_DIR="$(abspath target/coverage)" scripts/test.sh --run-cached "$(_osprey)" $(ONLY)

# Like CI, refuses a threshold below origin/main's [COVERAGE-RATCHET]. A release archive has no git, so no baseline.
_coverage_check:
	@base="$(BASELINE)"; main=target/main-thresholds.json; \
	if [ -z "$$base" ] && git show origin/main:./coverage-thresholds.json > "$$main" 2>/dev/null; then base="$$main"; fi; \
	node scripts/coverage.mjs $${base:+--baseline "$$base"} . target/coverage/*.json

# Regenerate the four foreign AST models from each language's compiler, then build the map.
_ast-compare: setup
	bash $(_ast_map)/run.sh
	$(MAKE) _ast-map

# Build and run the AST map against OSPREY_AST (default: ast.td at scripts/osprey-version).
_ast-map: setup
	OSPREY_AST="$(OSPREY_AST)" scripts/test.sh "$(_osprey)" ast_map
