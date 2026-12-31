#!/usr/bin/env bash
# Waits until GitHub has tested the app at a commit, and fetches its pictures and logs into `build/results`. Needs only
# git, so that it works wherever an agent runs, also without a Mac: git push && apps/apple/scripts/results.sh
set -euo pipefail
cd "$(dirname "$0")/.."
commit="$(git rev-parse "${1:-HEAD}")"
minutes="${2:-40}"
for ((round = 0; round < minutes * 3; round++)); do
  git fetch --quiet --depth 1 origin app-results 2>/dev/null &&
    [ "$(git log -1 --format=%s FETCH_HEAD)" = "Results of $commit" ] && {
    rm -rf build/results && mkdir -p build/results
    # From the top: in a folder, git would look for the same folder there.
    git -C "$(git rev-parse --show-toplevel)" archive FETCH_HEAD | tar -x -C build/results
    cat build/results/README.md
    ! grep -q "failed" build/results/README.md
    exit
  }
  sleep 20
done
echo "No results of $commit after $minutes minutes. Has it been pushed, and has something in apps/apple changed? If not, start apps-full.yml by hand." >&2
exit 1
