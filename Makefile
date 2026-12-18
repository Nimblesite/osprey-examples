# Osprey Examples builds from this checkout alone, with released tools only: the compiler at scripts/osprey-version and
# the registry packages scripts/packages/osprey.lock pins. `make help` lists the targets; rarely used ones start with `_`.
SHELL := bash
.DEFAULT_GOAL := help
COMPILER = $(shell scripts/osprey-compiler.sh)
OSPREY ?= $(COMPILER)
# Osprey's AST at the released tag. The osprey canary passes its own checkout's ast.td instead.
OSPREY_AST ?=
OSPREY_TAG := $(shell tr -d '[:space:]' < scripts/osprey-version)
AST_MAP := src/osprey/examples/ast_map
LAID := src/osprey/packages/express src/osprey/packages/json src/osprey/packages/.lock

.PHONY: help setup lint test ci ast-map ast-compare clean _ast-map

## help: List the targets.
help:
	@grep -hE '^## ' Makefile | sed 's/^## //'

## setup: Fetch the released compiler and the registry packages (express, json). Needs git-lfs, node and uv.
setup:
	git lfs install --local --skip-repo
	git lfs pull
	scripts/osprey-packages.sh
	$(COMPILER) --version

## lint: Every example has a check and a README; links, shell, Python, workflows and duplication.
lint: setup
	scripts/lint.sh

## test: Every example's checks under GC and ARC. ONLY="handlers talon" narrows it. Expect "<n> checks, 0 failed".
test: setup
	scripts/test.sh $(COMPILER) $(ONLY)

## ci: What GitHub requires: lint, then test.
ci: lint test

## ast-map: Build the AST feature map (Osprey beside Python, TypeScript, C# and Rust) into target/ast-map; open its index.html.
ast-map: setup
	$(MAKE) _ast-map OSPREY=$(COMPILER)
	@echo "open target/ast-map/index.html"

## ast-compare: Regenerate the four foreign AST models from each language's real compiler, then the map. Needs python3, node, dotnet and rustc.
ast-compare: setup
	bash $(AST_MAP)/run.sh
	$(MAKE) _ast-map OSPREY=$(COMPILER)

## clean: Delete everything the build writes.
clean:
	rm -rf target $(LAID)

# _ast-map: The map with OSPREY against OSPREY_AST (default: ast.td at the released tag). Ends "<n> problems", which must be 0.
# OSPREY_GC_HEAP_MB keeps the collector from running: a collection frees live objects in this program
# (https://github.com/Nimblesite/osprey/issues/672). Delete it when that issue closes.
_ast-map:
	mkdir -p target/osprey target/ast-map/probes
	$(if $(OSPREY_AST),cp "$(OSPREY_AST)" target/osprey/ast.td,curl -fsSL -o target/osprey/ast.td https://raw.githubusercontent.com/Nimblesite/osprey/$(OSPREY_TAG)/src/toolchain/schemas/ast.td)
	set -o pipefail && OSPREY_BIN="$(OSPREY)" OSPREY_GC_HEAP_MB=2048 "$(OSPREY)" $(AST_MAP)/map/ast-map.py --run --quiet --no-warnings | awk '{print; last = $$0} END {exit last !~ / 0 problems$$/}'
	cp $(AST_MAP)/map/index.html $(AST_MAP)/map/map.css $(AST_MAP)/map/*.js target/ast-map/
