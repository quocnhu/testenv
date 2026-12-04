#!/usr/bin/env bash
set -euo pipefail

BASE="${1:-http://localhost}"

echo "Checking $BASE/.well-known/health"
curl -fsSLk --retry 15 --retry-delay 2 --retry-connrefused \
  "$BASE/.well-known/health"

echo "Checking $BASE/api/hello"
curl -fsSLk --retry 15 --retry-delay 2 --retry-connrefused \
  "$BASE/api/hello"

echo
echo "Smoke test passed."
