#!/usr/bin/env bash
set -euo pipefail
root="$(realpath "${1:?runtime directory}")"
report="$(realpath -m "${2:?report path}")"
chrome="$(command -v google-chrome || command -v chromium)"
test -x "$chrome"
tmp="$(mktemp -d)"
trap 'kill ${chrome_pid:-} ${server_pid:-} 2>/dev/null || true; wait ${chrome_pid:-} ${server_pid:-} 2>/dev/null || true; rm -rf "$tmp"' EXIT
# Caller creates a fresh network namespace with loopback only.
python3 -m http.server 8765 --bind 127.0.0.1 --directory "$root" >"$tmp/server.log" 2>&1 &
server_pid=$!
"$chrome" --headless=new --no-sandbox --disable-dev-shm-usage --disable-background-networking --disable-extensions --no-first-run --user-data-dir="$tmp/chrome" --remote-debugging-port=9222 about:blank >"$tmp/chrome.log" 2>&1 &
chrome_pid=$!
node "$(dirname "$0")/run_wasm_cdp.mjs" http://127.0.0.1:8765/index.html "$report" browser "$chrome_pid" "${3:-staged-per-scan}"
