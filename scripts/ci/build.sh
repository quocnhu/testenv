#!/usr/bin/env bash
set -euo pipefail

: "${DOCKERHUB_USER:?DOCKERHUB_USER is required}"
VERSION="${VERSION:-build-${BUILD_NUMBER:-$(git rev-parse --short HEAD 2>/dev/null || echo local)}}"

echo "Building $DOCKERHUB_USER/testbackend26:latest and :$VERSION"
docker build \
  -t "$DOCKERHUB_USER/testbackend26:latest" \
  -t "$DOCKERHUB_USER/testbackend26:$VERSION" \
  ./backend

echo "Building $DOCKERHUB_USER/testfrontend26:latest and :$VERSION"
docker build \
  -t "$DOCKERHUB_USER/testfrontend26:latest" \
  -t "$DOCKERHUB_USER/testfrontend26:$VERSION" \
  ./frontend
