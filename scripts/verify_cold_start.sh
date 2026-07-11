#!/usr/bin/env bash
# Cold-start smoke test for the Expenditure Docker Compose stack.
#
# Guarantees a genuinely cold start (down -v), brings the whole stack up using
# Compose's native `--wait` flag (which blocks until every service with a
# healthcheck reports healthy, or exits non-zero on failure/timeout — no
# hand-rolled polling loop, per 01-RESEARCH.md's "Don't Hand-Roll" table), and
# always tears back down so the script is safely re-runnable.
#
# NOTE: this script cannot fully pass until Plan 01-02 (Dockerfiles) and
# Plan 01-03 (Django app) exist — backend/celery-worker/celery-beat will fail
# to build until then. Plan 01-08 is where this script is run end-to-end and
# required to exit 0 as the phase-gate proof of INFRA-01.

set -euo pipefail

cleanup() {
  echo "Cleaning up: docker compose down"
  docker compose down
}
trap cleanup EXIT

echo "Tearing down any existing stack (cold start: down -v)..."
docker compose down -v

echo "Bringing the stack up cold and waiting for every healthchecked service to report healthy..."
if docker compose up -d --wait; then
  echo "COLD START OK"
  exit 0
else
  echo "Cold start FAILED — dumping last 50 lines of logs per service for diagnosis:"
  docker compose logs --tail=50
  exit 1
fi
