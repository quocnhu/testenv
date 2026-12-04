#!/usr/bin/env bash
set -euo pipefail

DOCKERHUB_USER="${DOCKERHUB_USER:-nquocnhu95it}"

BACKEND_IMAGE="$DOCKERHUB_USER/testbackend26"
FRONTEND_IMAGE="$DOCKERHUB_USER/testfrontend26"

SHA="$(git rev-parse --short HEAD 2>/dev/null || echo manual)"

if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  SHA="${SHA}-dirty"
fi

BACKEND_SHA="$SHA"
FRONTEND_SHA="$SHA"

echo "Building $BACKEND_IMAGE:latest and :$BACKEND_SHA"
docker build -t "$BACKEND_IMAGE:latest" -t "$BACKEND_IMAGE:$BACKEND_SHA" ./backend

echo "Building $FRONTEND_IMAGE:latest and :$FRONTEND_SHA"
docker build -t "$FRONTEND_IMAGE:latest" -t "$FRONTEND_IMAGE:$FRONTEND_SHA" ./frontend

echo "Pushing images"
docker push "$BACKEND_IMAGE:latest"
docker push "$BACKEND_IMAGE:$BACKEND_SHA"
docker push "$FRONTEND_IMAGE:latest"
docker push "$FRONTEND_IMAGE:$FRONTEND_SHA"

echo "Done:"
echo "  $BACKEND_IMAGE:latest  ($BACKEND_SHA)"
echo "  $FRONTEND_IMAGE:latest ($FRONTEND_SHA)"
