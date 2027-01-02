#!/usr/bin/env bash
set -euo pipefail
root="$(realpath "${1:?runtime directory}")"
report="$(realpath -m "${2:?report path}")"
chrome="$(command -v google-chrome || command -v chromium)"
test -x "$chrome"
tmp="$(mktemp -d)"
# Each launched service owns its process group. Chromium's parent can exit
# before renderers and profile writers; terminate the entire private group.
cleanup(){
  local rc=$? cleanup_rc=0 pid attempt
  trap - EXIT
  set +e
  for pid in "${chrome_pid:-}" "${server_pid:-}"; do
    if [[ "$pid" =~ ^[1-9][0-9]*$ ]]; then
      kill -TERM -- "-$pid" 2>/dev/null
    fi
  done
  for ((attempt=0; attempt<50; attempt++)); do
    local live=0
    for pid in "${chrome_pid:-}" "${server_pid:-}"; do
      if [[ "$pid" =~ ^[1-9][0-9]*$ ]] && kill -0 -- "-$pid" 2>/dev/null; then live=1; fi
    done
    ((live==0)) && break
    sleep .1
  done
  for pid in "${chrome_pid:-}" "${server_pid:-}"; do
    if [[ "$pid" =~ ^[1-9][0-9]*$ ]]; then
      kill -KILL -- "-$pid" 2>/dev/null
      # Also handle a launcher that failed before creating its process group.
      kill -KILL "$pid" 2>/dev/null
      wait "$pid" 2>/dev/null
    fi
  done
  # A child may have been exiting or finishing a profile write. Retry only
  # cleanup, never inference, and fail if the disposable directory survives.
  for ((attempt=0; attempt<30; attempt++)); do
    rm -rf -- "$tmp"
    [[ ! -e "$tmp" ]] && break
    sleep .2
  done
  if [[ -e "$tmp" ]]; then
    echo 'OCR runner could not remove its temporary profile' >&2
    cleanup_rc=1
  fi
  # Preserve every actual OCR/assertion failure even if cleanup succeeded.
  if ((rc!=0)); then exit "$rc"; fi
  exit "$cleanup_rc"
}
trap cleanup EXIT
# Caller creates a fresh network namespace with loopback only.
setsid python3 -m http.server 8765 --bind 127.0.0.1 --directory "$root" >"$tmp/server.log" 2>&1 &
server_pid=$!
setsid "$chrome" --headless=new --no-sandbox --disable-dev-shm-usage --disable-background-networking --disable-extensions --no-first-run --user-data-dir="$tmp/chrome" --remote-debugging-port=9222 about:blank >"$tmp/chrome.log" 2>&1 &
chrome_pid=$!
if [[ "${3:-}" == production-comparison ]]; then
  node "$(dirname "$0")/run-comparison-cdp.mjs" http://127.0.0.1:8765/index.html "$report"
else
  node "$(dirname "$0")/run_wasm_cdp.mjs" http://127.0.0.1:8765/index.html "$report" browser "$chrome_pid" "${3:-staged-per-scan}"
fi
