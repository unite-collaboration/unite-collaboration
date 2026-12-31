#!/usr/bin/env bash
# Builds and tests the app: scripts/test.sh "platform=macOS" mac. Needs a Mac with xcodegen, and a server from
# `scripts/serve.sh` at UNITE_SERVER. Pictures and logs end up in `build/results/mac`. With `essentials` as the third word, only what
# every push has to pass. One test alone: ONLY=UniteUITests/FlowTests/testRecording.
set -uo pipefail
cd "$(dirname "$0")/.."
destination="${1:-platform=macOS}"
results="$PWD/build/results/${2:-mac}"
rm -rf "$results" build/tests.xcresult build/first.xcresult
mkdir -p "$results"
xcodegen --quiet || exit 1
export TEST_RUNNER_UNITE_SERVER="${UNITE_SERVER:-http://localhost:3000}"
# What the app on a device says about itself. Afterwards, the device no longer has it.
if [ "$destination" != platform=macOS ]; then
  device="${destination##*name=}"
  device="${device%%,*}"
  xcrun simctl bootstatus "$device" -b >/dev/null 2>&1 || true
  xcrun simctl spawn "$device" log stream --level info --style compact \
    --predicate 'subsystem == "com.unite-collaboration.app" OR process == "UniteWidgets"
      OR (process IN {"chronod", "liveactivitiesd", "SpringBoard"} AND eventMessage CONTAINS "unite-collaboration" AND messageType IN {"error", "fault"})' >build/app.log 2>&1 &
  listener=$!
fi
# Those only take pictures for the website.
which=(-skip-testing:UniteUITests/PicturesTests)
[ "${3:-}" = essentials ] && which=(-only-testing:UniteTests -only-testing:UniteUITests/EssentialTests)
[ -n "${ONLY:-}" ] && which=("-only-testing:$ONLY")
[ -n "${REPEAT:-}" ] && which=(-only-testing:UniteTests)
run() {
  xcodebuild "$1" -project Unite.xcodeproj -scheme Unite -destination "$destination" -derivedDataPath build/derived "${@:2}"
}
run_tests() {
  rm -rf "$1"
  run test-without-building -resultBundlePath "$1" "${@:2}" >>build/xcodebuild.log 2>&1
}
run build-for-testing >build/xcodebuild.log 2>&1
status=$?
if [ $status -eq 0 ]; then
  run_tests build/tests.xcresult "${which[@]}"
  status=$?
  # With REPEAT=20, only the tests without the page, again and again with a new app: for what goes wrong only at times.
  for ((i = 1; i < ${REPEAT:-1} && status == 0; i++)); do
    [ -n "${device:-}" ] && xcrun simctl uninstall "$device" com.unite-collaboration.app
    run_tests build/tests.xcresult "${which[@]}"
    status=$?
    echo "Run $((i + 1)): $status"
  done
  # Whatever has failed gets a second chance, in a program of its own: at times a simulator at GitHub loses a tap, or is not even
  # ready. Xcode could do that as well, but not once the program with the tests has ended. What needed it is said.
  if [ $status -ne 0 ] && [ -z "${REPEAT:-}" ]; then
    again=()
    while read -r test; do again+=("-only-testing:$test"); done < <(python3 scripts/failed.py build/tests.xcresult)
    echo "::warning title=${2:-mac}::A second try for ${again[*]:-everything}" | tee -a build/xcodebuild.log
    mv build/tests.xcresult build/first.xcresult 2>/dev/null
    run_tests build/tests.xcresult "${again[@]:-${which[@]}}"
    status=$?
  fi
fi
if [ -n "${listener:-}" ]; then
  kill "$listener" 2>/dev/null || true
  # Whether the system knows what draws the lock screen, and what it says about it.
  if [ $status -ne 0 ]; then
    {
      ls -la build/derived/Build/Products/Debug-iphonesimulator/Unite.app/PlugIns
      plutil -p build/derived/Build/Products/Debug-iphonesimulator/Unite.app/PlugIns/UniteWidgets.appex/Info.plist
      xcrun simctl spawn "$device" pluginkit -m -v -p com.apple.widgetkit-extension | grep -i unite
      xcrun simctl spawn "$device" log show --last 5m --info --debug --style compact --predicate \
        'process == "UniteWidgets" OR process IN {"chronod", "liveactivitiesd", "pkd"} OR (process IN {"SpringBoard", "runningboardd", "launchd_sim"} AND eventMessage CONTAINS[c] "unitewidgets") OR (process == "SpringBoard" AND eventMessage CONTAINS[c] "activit")' |
        grep -iE "unite|activit.*(error|fail)|extension.*(error|fail)" | cut -c 1-500 | tail -n 500
    } >"$results/lock-screen.txt" 2>&1
  fi
  # Two devices at once are too much for a small machine.
  xcrun simctl shutdown "$device" >/dev/null 2>&1 || true
  cut -c 1-400 build/app.log | tail -n 300 >"$results/app.txt"
  # The lock screen and the Dynamic Island are a program of their own, and nothing else says when it ends.
  find ~/Library/Logs/DiagnosticReports -name "Unite*" -mmin -60 -exec python3 scripts/crash.py {} + >"$results/crashes.txt" 2>&1
fi
{
  grep -a "^On the screen:" build/xcodebuild.log | tail -n 2
  grep -aE "\.swift:[0-9]+.*(error|warning):|^xcodebuild: error|^✔|^✘|^Test Case|\*\* |^::warning" build/xcodebuild.log
  echo "--- the end of the log"
  tail -n 60 build/xcodebuild.log
} >"$results/log.txt"
# What the app says about itself, for when something fails.
if [ $status -ne 0 ]; then
  if [ "$destination" = platform=macOS ]; then
    about='subsystem == "com.unite-collaboration.app" OR (process == "Unite" AND subsystem == "com.apple.AuthenticationServices")'
    # Who asks, and who shows the page of Google.
    about+=' OR process == "SafariLaunchAgent" OR (process == "Safari" AND eventMessage CONTAINS[c] "authenticat")'
    log show --last 15m --info --style compact --predicate "$about" 2>&1 | cut -c 1-400 | tail -n 300 >"$results/app.txt"
  fi
  grep -aE "^ +t = |^Pressed|^It is still|^On the screen|Test Case" build/xcodebuild.log |
    grep -vE "Checking|Capturing|Requesting" >"$results/steps.txt"
fi
# What the first try has seen is in a folder of its own.
pictures() {
  [ -d "$1" ] || return 0
  mkdir -p "$2"
  xcrun xcresulttool export attachments --path "$1" --output-path build/attachments >/dev/null
  python3 - build/attachments "$2" <<'PYTHON'
import json, pathlib, re, shutil, sys
source, target = map(pathlib.Path, sys.argv[1:])
for test in json.loads((source / "manifest.json").read_text()):
    for each in test["attachments"]:
        name = each["suggestedHumanReadableName"]
        # "recording 01 start_0_<UUID>.png"
        name = re.sub(r"_\d+_[0-9A-F-]{36}", "", name).replace(" ", "-")
        if re.match(r"([a-z]+-)?\d\d-", name):
            shutil.copy(source / each["exportedFileName"], target / name)
PYTHON
  rm -rf build/attachments
}
pictures build/first.xcresult "$results/first-try"
pictures build/tests.xcresult "$results"
exit $status
