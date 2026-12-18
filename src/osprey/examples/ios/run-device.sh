#!/usr/bin/env bash
# Implements [IOS-SWIFT-HOST]: build, sign, install and launch on a physical iPhone.
set -euo pipefail

usage() {
    echo "Usage: OSPREY_DEVELOPMENT_TEAM=<team-id> [OSPREY_DEVICE_ID=<identifier-or-udid>] $0"
}
if [[ $# != 0 ]]; then
    if [[ $# == 1 && $1 == --help ]]; then usage; exit 0; fi
    usage >&2; exit 2
fi
: "${OSPREY_DEVELOPMENT_TEAM:?Set OSPREY_DEVELOPMENT_TEAM to your Xcode signing team ID.}"

script_dir=$(cd "$(dirname "$0")" && pwd)
example_dir=${OSPREY_IOS_EXAMPLE_DIR:-$script_dir}
scheme=${OSPREY_IOS_SCHEME:-OspreyCounter}
bundle_id=${OSPREY_IOS_BUNDLE_ID:-org.ospreylang.OspreyCounter}
scratch=$(mktemp -d "${TMPDIR:-/tmp}/osprey-device.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
xcrun devicectl list devices --quiet --json-output "$scratch/devices.json"
selection=$(node --input-type=module - "$scratch/devices.json" <<'JS'
import { readFileSync } from "node:fs";
const { devices } = JSON.parse(readFileSync(process.argv[2], "utf8")).result;
const requested = process.env.OSPREY_DEVICE_ID;
const connected = (phone) => phone.connectionProperties?.tunnelState === "connected";
const phones = devices.filter((phone) => phone.hardwareProperties?.deviceType === "iPhone" &&
    (requested ? [phone.identifier, phone.hardwareProperties.udid].includes(requested) : connected(phone)));
const [phone] = phones;
const error = phones.length !== 1
    ? `Select one connected iPhone with OSPREY_DEVICE_ID. Run xcrun devicectl list devices. ${phones.map((d) => d.identifier).join(", ")}`
    : !connected(phone) ? "Connect the selected iPhone, unlock it and trust this Mac, then retry."
    : phone.deviceProperties?.developerModeStatus !== "enabled"
        ? "Enable Developer Mode on the iPhone in Settings > Privacy & Security, then retry."
        : null;
if (error) {
    console.error(error);
    process.exitCode = 1;
} else {
    console.log(phone.identifier, phone.hardwareProperties.udid);
}
JS
)
read -r device device_udid <<< "$selection"
OSPREY_DEVICE_UDID="$device_udid" "$script_dir/build.sh" ios-device
app="$example_dir/build/ios-device/products/$scheme.app"
xcrun devicectl device install app --device "$device" "$app"
if xcrun devicectl device process launch --terminate-existing --device "$device" "$bundle_id"; then
    echo "$scheme launched on your iPhone."
else
    status=$?
    echo "Launch failed. Keep the iPhone unlocked and resolve the device error above, then retry." >&2
    exit "$status"
fi
