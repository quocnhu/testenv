#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

set -a
# shellcheck disable=SC1091
. ./.env
set +a

: "${GITHUB_TOKEN:?Set GITHUB_TOKEN in testenv/.env first}"
: "${GITHUB_REPO_URL:?Set GITHUB_REPO_URL in testenv/.env first}"

OWNER="${GITHUB_OWNER:-quocnhu}"
REPO_NAME="$(basename "$GITHUB_REPO_URL" .git)"
OLD_REPOS=("testbackend26" "testfrontend26")

api() {
  curl -fsS \
    -H "Authorization: Bearer $GITHUB_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "$@"
}

echo "Checking GitHub token..."
api https://api.github.com/user >/dev/null
echo "Token is valid."

echo "Ensuring $OWNER/$REPO_NAME exists..."
if api "https://api.github.com/repos/$OWNER/$REPO_NAME" >/dev/null 2>&1; then
  echo "$OWNER/$REPO_NAME already exists"
else
  api -X POST https://api.github.com/user/repos \
    -H "Content-Type: application/json" \
    -d "{\"name\":\"$REPO_NAME\",\"private\":false}" >/dev/null
  echo "created $OWNER/$REPO_NAME"
fi

git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/$OWNER/$REPO_NAME.git"

echo "Pushing main..."
git -c credential.helper='!f() { echo username=x-access-token; echo "password=$GITHUB_TOKEN"; }; f' \
  push -u origin main

echo "Configuring GitHub webhook..."
if ! ./scripts/create-github-webhook.sh; then
  echo "WARNING: webhook setup failed (token needs admin:repo_hook or Webhooks write)."
fi

if [ "${DELETE_OLD_REPOS:-true}" = "true" ]; then
  for repo in "${OLD_REPOS[@]}"; do
    status="$(curl -s -o /dev/null -w '%{http_code}' \
      -X DELETE \
      -H "Authorization: Bearer $GITHUB_TOKEN" \
      -H "Accept: application/vnd.github+json" \
      "https://api.github.com/repos/$OWNER/$repo")"
    case "$status" in
      204) echo "deleted $OWNER/$repo" ;;
      404) echo "$OWNER/$repo does not exist" ;;
      403) echo "WARNING: cannot delete $OWNER/$repo (token needs delete_repo scope)" ;;
      *)   echo "WARNING: delete $OWNER/$repo returned HTTP $status" ;;
    esac
  done
fi

echo
echo "Done: https://github.com/$OWNER/$REPO_NAME"
echo "Next:"
echo "  ./scripts/create-jenkins-job.sh"
echo "  ./scripts/trigger-jenkins.sh"
