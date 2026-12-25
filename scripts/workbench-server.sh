#!/usr/bin/env bash
set -euo pipefail

readonly PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$PROJECT_ROOT"
export GOOGLE_CLOUD_PROJECT='demo-codaigram'
export FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'

readonly SERVER_LOG_FILE="$PROJECT_ROOT/logs/server.log"
readonly CONSOLE_LOGGER="$PROJECT_ROOT/scripts/append-console-jsonl.mjs"
mkdir -p "$(dirname "$SERVER_LOG_FILE")"

node "$PROJECT_ROOT/scripts/normalize-server-log.mjs" "$SERVER_LOG_FILE"

npx tsc -b server > >(node "$CONSOLE_LOGGER" "$SERVER_LOG_FILE" compiler INFO) 2> >(node "$CONSOLE_LOGGER" "$SERVER_LOG_FILE" compiler WARN >&2)
node server/dist/index.js > >(node "$CONSOLE_LOGGER" "$SERVER_LOG_FILE" server INFO) 2> >(node "$CONSOLE_LOGGER" "$SERVER_LOG_FILE" server WARN >&2)
