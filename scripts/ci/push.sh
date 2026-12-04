#!/usr/bin/env bash
set -euo pipefail

: "${DOCKERHUB_USER:?DOCKERHUB_USER is required}"
VERSION="${VERSION:-build-${BUILD_NUMBER:-$(git rev-parse --short HEAD 2>/dev/null || echo local)}}"

docker push "$DOCKERHUB_USER/testbackend26:latest"
docker push "$DOCKERHUB_USER/testbackend26:$VERSION"
docker push "$DOCKERHUB_USER/testfrontend26:latest"
docker push "$DOCKERHUB_USER/testfrontend26:$VERSION"
