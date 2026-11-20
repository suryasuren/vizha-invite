#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_PATH:?GITHUB_PATH must identify the runner path file}"
postgres_bin="${VIZHA_POSTGRES_BIN:-/usr/lib/postgresql/16/bin}"

# Ubuntu 24.04 runners include PostgreSQL. Verify before publishing its path.
for tool in initdb pg_ctl postgres psql pg_dump pg_restore; do
  if [[ ! -x "$postgres_bin/$tool" ]]; then
    printf 'Required PostgreSQL tool is unavailable: %s\n' "$postgres_bin/$tool" >&2
    exit 1
  fi
  "$postgres_bin/$tool" --version
done

printf '%s\n' "$postgres_bin" >> "$GITHUB_PATH"
