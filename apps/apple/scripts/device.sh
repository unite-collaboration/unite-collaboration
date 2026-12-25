#!/usr/bin/env bash
# Builds the app and puts it on an iPhone or iPad of your own: scripts/device.sh [name or UDID]. Needs a Mac with xcodegen
# and an Apple account in Xcode. A free one is enough: then the app opens for seven days, until this runs again.
# The team comes from Xcode, or from UNITE_TEAM. The app has an identifier of its own (UNITE_BUNDLE_ID), so that the
# real one is never registered for the team of a single person.
set -euo pipefail
cd "$(dirname "$0")/.."
team="${UNITE_TEAM:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null |
  sed -n 's/.*teamID = "\{0,1\}\([A-Z0-9]*\).*/\1/p' | sort -u)}"
if [ "$(wc -w <<<"$team")" -ne 1 ]; then
  echo "Set UNITE_TEAM to one of the teams in Xcode, Settings, Accounts. Found: ${team:-none}" >&2
  exit 1
fi
id="${UNITE_BUNDLE_ID:-com.unite-collaboration.app.dev}"
mkdir -p build
xcodegen --quiet
if ! xcodebuild build -project Unite.xcodeproj -scheme Unite -destination "generic/platform=iOS" \
  -derivedDataPath build/device -allowProvisioningUpdates \
  CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" DEVELOPMENT_TEAM="$team" \
  PRODUCT_BUNDLE_IDENTIFIER="$id" >build/device.log 2>&1; then
  grep -E "error:" build/device.log | sort -u >&2 || tail -n 30 build/device.log >&2
  exit 1
fi
app="$PWD/build/device/Build/Products/Debug-iphoneos/Unite.app"
echo "Built $app"
if [ -z "${1:-}" ]; then
  echo "To install it, name a device:"
  xcrun devicectl list devices
  exit 0
fi
xcrun devicectl device install app --device "$1" "$app"
xcrun devicectl device process launch --device "$1" "$id" ||
  echo "Installed, but not opened. Unlock the device, and trust the developer in Settings, General, VPN & Device Management."
