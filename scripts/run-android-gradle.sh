#!/usr/bin/env bash
# Run from the generated Android wrapper. Retry only a repository HTTP 429.
# Never suppress compilation errors or successful-build artifact checks.
set -uo pipefail
log="$(mktemp)" || exit 1
trap 'rm -f "$log"' EXIT
for attempt in 1 2 3 4; do
  if bash ./gradlew --no-daemon "$@" 2>&1 | tee "$log"; then
    exit 0
  else
    status=$?
  fi
  if [[ "$attempt" == 4 ]] || ! grep -Eq 'status code 429|HTTP (status )?429|429 Too Many Requests' "$log"; then
    exit "$status"
  fi
  echo "::warning::Maven dependency rate limit; retrying Gradle after backoff (attempt $attempt of 4)."
  sleep "$((30 * (2 ** (attempt - 1))))" || exit 1
done
exit 1
