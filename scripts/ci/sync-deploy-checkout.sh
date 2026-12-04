#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TESTENV_WORKDIR="${TESTENV_WORKDIR:-$ROOT}"
cd "$TESTENV_WORKDIR"

if [ ! -d .git ]; then
  echo "WARNING: $TESTENV_WORKDIR is not a git checkout. Skipping compose/config sync."
  exit 0
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "WARNING: $TESTENV_WORKDIR has uncommitted changes. Skipping compose/config sync; images still deploy with the current files."
  exit 0
fi

if [ "$(git rev-parse --abbrev-ref HEAD)" != "main" ]; then
  echo "WARNING: $TESTENV_WORKDIR is not on the main branch. Skipping compose/config sync."
  exit 0
fi

if ! git fetch --prune origin main; then
  echo "WARNING: could not fetch origin/main. Skipping compose/config sync."
  exit 0
fi

if [ "$(git rev-list --count origin/main..HEAD 2>/dev/null || echo 0)" != "0" ]; then
  echo "WARNING: $TESTENV_WORKDIR has commits not pushed to origin/main. Skipping compose/config sync."
  exit 0
fi

git reset --hard origin/main
echo "Deployment checkout synced to $(git rev-parse --short HEAD)."
