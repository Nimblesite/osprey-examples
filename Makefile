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
_osprey_tag := $(shell tr -d '[:space:]' < scripts/osprey-version)
_ast_map := src/osprey/examples/ast_map
_laid := src/osprey/packages/express src/osprey/packages/json src/osprey/packages/.lock

# Standard Targets ([MAKE-TARGETS])
.PHONY: setup build lint test ci clean

## setup: Fetch Git LFS files, lay locked registry packages and verify the pinned compiler.
setup:
	git lfs install --local --skip-repo
	git -c core.hooksPath=/dev/null lfs fetch
	git -c core.hooksPath=/dev/null lfs checkout
	scripts/osprey-packages.sh
	"$(_osprey)" --version

## build: Phase 1 — compile every example under GC and ARC, pre-build test suites and check host targets. ONLY="handlers talon" narrows it.
build: setup
	scripts/test.sh --build "$(_osprey)" $(ONLY)

## lint: Phase 1 — READMEs, links, Osprey flavors, shell, workflows, 3-phase CI shape, Rust clippy and Deslop duplication.
lint: setup
	OSPREY="$(_osprey)" scripts/lint.sh

## test: Phase 2 + 3 — fail-fast checks, goldens, E2E journeys and coverage gate under GC and ARC. ONLY="handlers talon" narrows it.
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

_coverage_check:
	node scripts/coverage.mjs . target/coverage/*.json

# Regenerate the four foreign AST models from each language's compiler, then build the map.
_ast-compare: setup
	bash $(_ast_map)/run.sh
	$(MAKE) _ast-map

# Build and run the AST map against OSPREY_AST (default: ast.td at scripts/osprey-version). Ends "<n> problems", which must be 0.
_ast-map:
	$(MKDIR) target/osprey target/ast-map/probes
	$(if $(OSPREY_AST),cp "$(OSPREY_AST)" target/osprey/ast.td,curl -fsSL -o target/osprey/ast.td https://raw.githubusercontent.com/Nimblesite/osprey/$(_osprey_tag)/src/toolchain/schemas/ast.td)
	OSPREY_BIN="$(_osprey)" bash -o pipefail -c '"$$OSPREY_BIN" "$$1" --run --quiet --no-warnings | awk "$$2"' _ "$(_ast_map)/map/ast-map.py" '{print; last = $$0} END {exit last !~ / 0 problems$$/}'
	cp $(_ast_map)/map/index.html $(_ast_map)/map/map.css $(_ast_map)/map/*.js target/ast-map/
