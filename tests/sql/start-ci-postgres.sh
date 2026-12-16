#!/usr/bin/env bash
# GitHub hosted Ubuntu 24.04 only; no connection to hosted Supabase.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != true || "${RUNNER_OS:-}" != Linux ]]; then
  echo "This setup is restricted to the disposable Linux CI runner" >&2
  exit 1
fi
export PGPORT=55432
bin=/usr/lib/postgresql/16/bin
if [[ ! -x "$bin/initdb" ]]; then
  sudo apt-get update
  sudo apt-get install -y postgresql-16 postgresql-client-16
fi
data="$(mktemp -d "$RUNNER_TEMP/workset-pg.XXXXXX")"
password="$(mktemp "$RUNNER_TEMP/workset-pw.XXXXXX")"
chmod 600 "$password"
printf '%s\n' test-only > "$password"
"$bin/initdb" -D "$data" --username=postgres --auth-local=trust --auth-host=scram-sha-256 --pwfile="$password"
rm -f "$password"
"$bin/pg_ctl" -D "$data" -l "$data/server.log" -o "-h 127.0.0.1 -p $PGPORT -k $data" -w start
export PGPASSWORD=test-only
"$bin/createdb" -h 127.0.0.1 -U postgres workset_test
"$bin/psql" -h 127.0.0.1 -U postgres -d workset_test -v ON_ERROR_STOP=1 -c 'select version();'
printf 'PGPORT=%s\n' "$PGPORT" >> "$GITHUB_ENV"
printf '%s\n' "$bin" >> "$GITHUB_PATH"
