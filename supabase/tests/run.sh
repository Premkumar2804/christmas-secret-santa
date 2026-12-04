#!/usr/bin/env bash
# Spins up a throwaway Postgres cluster, applies the migrations, runs the DB tests.
set -euo pipefail
cd "$(dirname "$0")/../.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
DIR=$(mktemp -d); chown postgres "$DIR" 2>/dev/null || true
RUN() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
RUN "$PGBIN/initdb -D $DIR/data -A trust >/dev/null"
RUN "$PGBIN/pg_ctl -D $DIR/data -o '-p 54329 -k $DIR' -l $DIR/log -w start >/dev/null"
trap 'RUN "$PGBIN/pg_ctl -D $DIR/data -m immediate stop >/dev/null"' EXIT
PSQL="$PGBIN/psql -h $DIR -p 54329 -U postgres -v ON_ERROR_STOP=1 -q postgres"
RUN "$PSQL -f supabase/tests/00_stub_supabase.sql"
for f in supabase/migrations/*.sql; do echo "migrate $f"; RUN "$PSQL -f $f"; done
RUN "$PSQL -f supabase/tests/selection_test.sql"
RUN "$PSQL -f supabase/tests/registration_test.sql"
