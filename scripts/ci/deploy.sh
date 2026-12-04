#!/usr/bin/env bash
set -euo pipefail

: "${TESTENV_WORKDIR:?TESTENV_WORKDIR is required}"
cd "$TESTENV_WORKDIR"

export BACKEND_TAG=latest
export FRONTEND_TAG=latest

services=(backend frontend nginx)

if [ "${DEPLOY_CLOUDFLARE:-false}" = "true" ]; then
  export COMPOSE_PROFILES=cloudflare
  services+=(cloudflared certbot)
fi

docker compose pull backend frontend
docker compose up -d --wait --wait-timeout 180 --no-deps "${services[@]}"
