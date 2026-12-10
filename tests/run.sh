#!/usr/bin/env bash
# Applies the migrations to a throwaway Postgres and runs the schema tests.
# Needs Docker. Leaves nothing behind.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAME="quorum-schema-test"
PORT="${TEST_PG_PORT:-55433}"
IMAGE="postgres:16-alpine"

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

echo "  starting $IMAGE on :$PORT"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=postgres -p "$PORT:5432" "$IMAGE" \
  -c wal_level=logical >/dev/null

for _ in $(seq 1 60); do
  if docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done

run() { docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q -f - < "$1"; }

echo "  applying harness"
run "$ROOT/tests/harness.sql"

for migration in "$ROOT"/supabase/migrations/*.sql; do
  echo "  applying $(basename "$migration")"
  run "$migration"
done

echo "  running tests"
# Run once: the suite inserts its own fixtures, so a second pass would collide.
set +e
output="$(docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < "$ROOT/tests/schema.test.sql" 2>&1)"
status=$?
set -e

echo "$output" | grep -E '^\s+(ok|all)|FAIL|ERROR' || true

if [ "$status" -ne 0 ]; then
  echo
  echo "  FAILED"
  exit "$status"
fi

echo "  passed"
