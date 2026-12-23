#!/bin/sh
# The C driver scripts/test.sh hands Osprey (OSPREY_CC) to link a graphics scene against bridge.c.
# With OSPREY_TEST_CACHE_DIR set, Osprey compiles with -c first: only the step that links takes the bridge.
for arg in "$@"; do
    [ "$arg" != -c ] || exec clang "$@"
done
exec clang "$@" "$(dirname "$0")/bridge.c"
