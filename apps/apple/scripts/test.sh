#!/usr/bin/env bash
# Builds and tests the app: scripts/test.sh "platform=macOS" mac. Needs a Mac with xcodegen, and a server from
# `scripts/serve.sh` at UNITE_SERVER. Pictures and logs end up in `build/results/mac`.
set -uo pipefail
cd "$(dirname "$0")/.."
destination="${1:-platform=macOS}"
results="$PWD/build/results/${2:-mac}"
rm -rf "$results" build/tests.xcresult
mkdir -p "$results"
xcodegen --quiet || exit 1
export TEST_RUNNER_UNITE_SERVER="${UNITE_SERVER:-http://localhost:3000}"
xcodebuild test -project Unite.xcodeproj -scheme Unite -destination "$destination" \
  -derivedDataPath build/derived -resultBundlePath build/tests.xcresult >build/xcodebuild.log 2>&1
status=$?
{
  grep -a "^On the screen:" build/xcodebuild.log | tail -n 2
  grep -aE "\.swift:[0-9]+.*(error|warning):|^xcodebuild: error|^✔|^✘|^Test Case|\*\* " build/xcodebuild.log
  echo "--- the end of the log"
  tail -n 60 build/xcodebuild.log
} >"$results/log.txt"
if [ -d build/tests.xcresult ]; then
  xcrun xcresulttool export attachments --path build/tests.xcresult --output-path build/attachments >/dev/null
  python3 - build/attachments "$results" <<'PYTHON'
import json, pathlib, re, shutil, sys
source, target = map(pathlib.Path, sys.argv[1:])
for test in json.loads((source / "manifest.json").read_text()):
    for each in test["attachments"]:
        name = each["suggestedHumanReadableName"]
        # "01 start_0_<UUID>.png"
        name = re.sub(r"_\d+_[0-9A-F-]{36}", "", name).replace(" ", "-")
        if re.match(r"\d\d-", name):
            shutil.copy(source / each["exportedFileName"], target / name)
PYTHON
fi
rm -rf build/attachments
exit $status
