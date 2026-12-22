#!/bin/sh
# The C driver scripts/test.sh hands Osprey (OSPREY_CC) to link a graphics scene against bridge.c.
exec clang "$@" "$(dirname "$0")/bridge.c"
