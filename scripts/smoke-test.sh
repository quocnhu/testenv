#!/usr/bin/env bash
set -euo pipefail

BASE="${1:-https://quocnhu.online}"

echo "Checking $BASE/.well-known/health"
curl -fsS --retry 15 --retry-delay 2 --retry-connrefused "$BASE/.well-known/health"

echo "Checking $BASE/api/hello"
curl -fsS --retry 15 --retry-delay 2 --retry-connrefused "$BASE/api/hello"

echo
echo "Smoke test passed."
