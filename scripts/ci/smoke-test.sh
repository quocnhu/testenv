#!/usr/bin/env bash
set -euo pipefail

curl -fsS --retry 15 --retry-delay 2 --retry-connrefused \
  http://nginx/.well-known/health

curl -fsS --retry 15 --retry-delay 2 --retry-connrefused \
  http://frontend:3100/api/hello
