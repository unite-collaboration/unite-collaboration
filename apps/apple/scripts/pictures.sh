#!/usr/bin/env bash
# Takes the pictures for the website and the docs in the real app, in light and dark: scripts/pictures.sh mac|iphone|ipad.
# What is on them is in `apps/website/scripts/shots.json`. Needs a Mac, and the demo at UNITE_SERVER, see
# `apps/website/scripts/app-server.mjs`. It changes how this Mac looks, so it is meant for the machines at GitHub (`pictures.yml`).
set -euo pipefail
cd "$(dirname "$0")/.."
device="$1"
results="$PWD/build/pictures"
shots="$PWD/../website/scripts/shots.json"
export UNITE_SERVER="${UNITE_SERVER:-http://localhost:3000}"
export TEST_RUNNER_UNITE_SERVER="$UNITE_SERVER"
mkdir -p "$results"
xcodegen --quiet

case "$device" in
  mac) destination="platform=macOS" ;;
  iphone) simulator="iPhone 17 Pro" ;;
  ipad) simulator="iPad Air 11-inch (M4)" ;;
esac
destination="${destination:-platform=iOS Simulator,name=${simulator:-}}"

run() {
  xcodebuild "$1" -project Unite.xcodeproj -scheme Unite -destination "$destination" -derivedDataPath build/derived \
    "${@:2}" >"build/pictures-$1.log" 2>&1 || {
    grep -aE "error:|\*\* |^On the" "build/pictures-$1.log" | tail -n 30
    tail -n 30 "build/pictures-$1.log"
    return 1
  }
}
run build-for-testing

if [ "$device" = mac ]; then
  swiftc -O -import-objc-header scripts/screen/VirtualDisplay.h scripts/screen/screen.swift -o build/screen
  build/screen show >build/screen.log 2>&1 &
  screen=$!
  trap 'kill $screen 2>/dev/null || true' EXIT
  sleep 8
  cat build/screen.log
  # As on a Mac with a trackpad.
  defaults write -g AppleShowScrollBars WhenScrolling
else
  xcrun simctl bootstatus "$simulator" -b >/dev/null
  xcrun simctl status_bar "$simulator" override --time "2026-10-15T10:24:00.000+00:00" --dataNetwork wifi --wifiMode active \
    --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100
fi

for theme in light dark; do
  TEST_RUNNER_PICTURES="$(jq -c --arg device "$device" --arg theme "$theme" \
    '.[$device] | to_entries | map({ name: "\($device)-\(.key)-\($theme)", page: .value })' "$shots")"
  export TEST_RUNNER_PICTURES
  if [ "$device" = mac ]; then
    if [ $theme = dark ]; then defaults write -g AppleInterfaceStyle Dark; else defaults delete -g AppleInterfaceStyle 2>/dev/null || true; fi
  else
    xcrun simctl ui "$simulator" appearance $theme
  fi
  # Once in a while a simulator does not answer. What has been taken stays, and only the rest is tried again.
  all="$TEST_RUNNER_PICTURES"
  for attempt in 1 2 3 4; do
    rm -rf build/pictures.xcresult build/attachments
    passed=true
    run test-without-building -only-testing:UniteUITests/PicturesTests -resultBundlePath build/pictures.xcresult || passed=false
    if [ "$device" != mac ]; then
      xcrun xcresulttool export attachments --path build/pictures.xcresult --output-path build/attachments >/dev/null
      jq -r '.[].attachments[] | "\(.exportedFileName) \(.suggestedHumanReadableName)"' build/attachments/manifest.json |
        while read -r file name; do
          case "$name" in "$device"-*) cp "build/attachments/$file" "$results/${name%%_*}.png" ;; esac
        done
    fi
    if [ $passed = true ]; then break; fi
    if [ $attempt = 4 ]; then exit 1; fi
    there="$(find "$results" -name '*.png' -exec basename {} .png \; | jq -R . | jq -cs .)"
    TEST_RUNNER_PICTURES="$(jq -c --argjson there "$there" 'map(select(.name | IN($there[]) | not))' <<<"$all")"
    echo "Attempt $attempt failed, still missing: $(jq -r 'map(.name) | join(", ")' <<<"$TEST_RUNNER_PICTURES")"
  done
  TEST_RUNNER_PICTURES="$all"

  if [ "$device" = mac ]; then
    # With the real corners of the window, which only the system can cut out. The test has added the account.
    app=build/derived/Build/Products/Debug/Unite.app
    open "$app" --args -AppleLanguages "(en)" -AppleLocale en_GB
    sleep 8
    jq -r '.[] | "\(.name) \(.page)"' <<<"$TEST_RUNNER_PICTURES" | while read -r name page; do
      open "${UNITE_SERVER/http:/unite:}/demo/?$page"
      sleep 8
      screencapture -x -o -l "$(build/screen window unite || build/screen window Unite)" "$results/$name.png" </dev/null
    done
    screencapture -x "$results/all-$theme.png"
    osascript -e 'quit app id "com.unite-collaboration.app"' || true
  fi
done
ls -la "$results"
