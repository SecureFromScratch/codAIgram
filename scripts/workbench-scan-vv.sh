#!/usr/bin/env bash
set -euo pipefail

readonly CODAIGRAM_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$CODAIGRAM_ROOT"
printf 'Building the scanner and its referenced packages...\n'
npx tsc -b scanner --pretty false

readonly SCAN_FOLDERS="../vv_ts"
printf 'Scanning class and interface declarations in:\n'
printf '  %s\n' $SCAN_FOLDERS
exec node scanner/dist/index.js vv_ts "$SCAN_FOLDERS" --server-url http://127.0.0.1:3001 "$@"
