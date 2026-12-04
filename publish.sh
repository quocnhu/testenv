#!/usr/bin/env bash
set -euo pipefail

DOCKERHUB_USER="${DOCKERHUB_USER:-nquocnhu95it}"

BACKEND_IMAGE="$DOCKERHUB_USER/testbackend26"
FRONTEND_IMAGE="$DOCKERHUB_USER/testfrontend26"

BACKEND_SHA="$(git -C backend rev-parse --short HEAD 2>/dev/null || echo manual)"
FRONTEND_SHA="$(git -C frontend rev-parse --short HEAD 2>/dev/null || echo manual)"

if ! git -C backend diff --quiet 2>/dev/null; then
  BACKEND_SHA="${BACKEND_SHA}-dirty"
fi

if ! git -C frontend diff --quiet 2>/dev/null; then
  FRONTEND_SHA="${FRONTEND_SHA}-dirty"
fi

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
