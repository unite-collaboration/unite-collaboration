#!/usr/bin/env bash
# Runs a server for the tests of the apps, with the stand-in for Google and invented people. Needs `pnpm build` and a
# Postgres at DATABASE_URL. Files cannot be uploaded: there is no S3 bucket.
set -euo pipefail
cd "$(dirname "$0")/../../api"
export PORT="${PORT:-3000}" GOOGLE_STAND_IN=http://localhost:3001
export PUBLIC_URL="http://localhost:$PORT" WEB_ROOT="$PWD/../web/dist" SEARCH_MODEL=off
# Each in a group of its own, because `node` may be a script that starts the real one.
set -m
trap 'for job in $(jobs -p); do kill -- "-$job"; done' EXIT
trap 'exit 0' INT TERM
node --env-file=.env.development dev/google.ts &
node --env-file=.env.development dist/main.js &
wait
