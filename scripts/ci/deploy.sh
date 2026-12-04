#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TESTENV_WORKDIR="${TESTENV_WORKDIR:-$ROOT}"
cd "$TESTENV_WORKDIR"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

export BACKEND_TAG=latest
export FRONTEND_TAG=latest

services=(backend frontend nginx)

if [ "${DEPLOY_CLOUDFLARE:-false}" = "true" ]; then
  export COMPOSE_PROFILES=cloudflare
  services+=(cloudflared certbot)
fi

docker compose pull backend frontend
docker compose up -d --wait --wait-timeout 180 --no-deps "${services[@]}"
