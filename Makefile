# Osprey Examples builds from this checkout alone, with released tools only: the compiler at scripts/osprey-version and
# the registry packages scripts/packages/osprey.lock pins.
.DEFAULT_GOAL := build
_compiler = $(shell scripts/osprey-compiler.sh)
_osprey = $(or $(OSPREY),$(_compiler))
# Osprey's AST at the released tag. The osprey canary passes its own checkout's ast.td instead.
OSPREY_AST ?=
_osprey_tag := $(shell tr -d '[:space:]' < scripts/osprey-version)
_ast_map := src/osprey/examples/ast_map
_laid := src/osprey/packages/express src/osprey/packages/json src/osprey/packages/.lock

.PHONY: build test ci lint _setup _ast-map _ast-compare _clean

## build: Build or check the examples without running their test suites. ONLY="handlers talon" narrows it.
build: _setup
	scripts/test.sh --build "$(_osprey)" $(ONLY)

_setup:
	git lfs install --local --skip-repo
	git lfs fetch
	git lfs checkout
	scripts/osprey-packages.sh
	"$(_osprey)" --version

## lint: Every example has a check and a README; links, Osprey flavors, shell, workflows and duplication.
lint: _setup
	scripts/lint.sh

## test: Every example's checks under GC and ARC. ONLY="handlers talon" narrows it. Expect "<n> checks, 0 failed".
test: _setup
	scripts/test.sh "$(_osprey)" $(ONLY)

## ci: What GitHub requires: lint, then test.
ci: lint
	$(MAKE) test

# Regenerate the four foreign AST models from each language's compiler, then build the map.
_ast-compare: _setup
	bash $(_ast_map)/run.sh
	$(MAKE) _ast-map

_clean:
	rm -rf target $(_laid)

# _ast-map: The map with OSPREY against OSPREY_AST (default: ast.td at the released tag). Ends "<n> problems", which must be 0.
# OSPREY_GC_HEAP_MB keeps the collector from running: a collection frees live objects in this program
# (https://github.com/Nimblesite/osprey/issues/672). Delete it when that issue closes.
_ast-map:
	mkdir -p target/osprey target/ast-map/probes
	$(if $(OSPREY_AST),cp "$(OSPREY_AST)" target/osprey/ast.td,curl -fsSL -o target/osprey/ast.td https://raw.githubusercontent.com/Nimblesite/osprey/$(_osprey_tag)/src/toolchain/schemas/ast.td)
	OSPREY_BIN="$(_osprey)" OSPREY_GC_HEAP_MB=2048 bash -o pipefail -c '"$$OSPREY_BIN" "$$1" --run --quiet --no-warnings | awk "$$2"' _ "$(_ast_map)/map/ast-map.py" '{print; last = $$0} END {exit last !~ / 0 problems$$/}'
	cp $(_ast_map)/map/index.html $(_ast_map)/map/map.css $(_ast_map)/map/*.js target/ast-map/
