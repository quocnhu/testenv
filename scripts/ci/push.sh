#!/usr/bin/env bash
set -euo pipefail

: "${DOCKERHUB_USER:?DOCKERHUB_USER is required}"
: "${VERSION:?VERSION is required}"

docker push "$DOCKERHUB_USER/testbackend26:latest"
docker push "$DOCKERHUB_USER/testbackend26:$VERSION"
docker push "$DOCKERHUB_USER/testfrontend26:latest"
docker push "$DOCKERHUB_USER/testfrontend26:$VERSION"
