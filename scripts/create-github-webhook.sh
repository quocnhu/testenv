#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -f .env ]; then
  echo "testenv/.env not found" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. ./.env
set +a

DRY_RUN=0
if [ "${1:-}" = "--dry-run" ]; then
  DRY_RUN=1
fi

OWNER="${GITHUB_OWNER:-quocnhu}"
TOKEN="${GITHUB_TOKEN:-}"
WEBHOOK_URL="https://${APP_DOMAIN:-quocnhu.online}/generic-webhook-trigger/invoke?token=${TESTENV_WEBHOOK_TOKEN:-}"

if [ -z "${TESTENV_WEBHOOK_TOKEN:-}" ]; then
  echo "TESTENV_WEBHOOK_TOKEN is empty in testenv/.env" >&2
  exit 1
fi

REPO_URL="${GITHUB_REPO_URL:-https://github.com/quocnhu/testenv.git}"
REPO="${GITHUB_REPO:-$(basename "$REPO_URL" .git)}"
repos=("$REPO")

if [ "$DRY_RUN" = "1" ]; then
  echo "Webhook URL: $WEBHOOK_URL"
  for repo in "${repos[@]}"; do
    echo "Would configure $OWNER/$repo -> https://api.github.com/repos/$OWNER/$repo/hooks"
  done
  exit 0
fi

if [ -z "$TOKEN" ]; then
  cat >&2 <<'EOF'
GITHUB_TOKEN is empty in testenv/.env.

Create a token:
  GitHub -> Settings -> Developer settings -> Personal access tokens
  - classic: scope "admin:repo_hook" (or "repo")
  - fine-grained: repository access + "Webhooks" read/write

Then set GITHUB_TOKEN=... in testenv/.env and run:
  ./scripts/create-github-webhook.sh
EOF
  exit 1
fi

api() {
  curl -fsS \
    -H "Authorization: Bearer $TOKEN" \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "$@"
}

make_payload() {
  local url="$1"
  local method="$2"
  METHOD="$method" HOOK_URL="$url" python3 - <<'PY'
import json
import os

payload = {
    "active": True,
    "events": ["push"],
    "config": {
        "url": os.environ["HOOK_URL"],
        "content_type": "json",
        "insecure_ssl": "0",
    },
}
if os.environ.get("METHOD") == "POST":
    payload["name"] = "web"
print(json.dumps(payload))
PY
}

for repo in "${repos[@]}"; do
  hooks_file="$(mktemp)"

  if ! api "https://api.github.com/repos/$OWNER/$repo/hooks" > "$hooks_file"; then
    rm -f "$hooks_file"
    echo "Failed to list hooks for $OWNER/$repo (check token permissions)" >&2
    exit 1
  fi

  existing_id="$(HOOK_URL="$WEBHOOK_URL" python3 - "$hooks_file" <<'PY'
import json
import os
import sys

hooks = json.load(open(sys.argv[1]))
url = os.environ["HOOK_URL"]
for hook in hooks:
    if hook.get("config", {}).get("url") == url:
        print(hook["id"])
        break
PY
)"
  rm -f "$hooks_file"

  if [ -n "$existing_id" ]; then
    payload="$(make_payload "$WEBHOOK_URL" PATCH)"
    api -X PATCH \
      -H "Content-Type: application/json" \
      --data-binary "$payload" \
      "https://api.github.com/repos/$OWNER/$repo/hooks/$existing_id" >/dev/null
    echo "updated webhook on $OWNER/$repo (id $existing_id)"
  else
    payload="$(make_payload "$WEBHOOK_URL" POST)"
    api -X POST \
      -H "Content-Type: application/json" \
      --data-binary "$payload" \
      "https://api.github.com/repos/$OWNER/$repo/hooks" >/dev/null
    echo "created webhook on $OWNER/$repo"
  fi
done

echo "Done. Push to main on $OWNER/$REPO to trigger testenv-ci."
