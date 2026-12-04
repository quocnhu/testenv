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

JOB_NAME="testenv-ci"
PIPELINE_FILE="$ROOT/jenkins/pipelines/testenv-ci.groovy"
JOB_XML="/tmp/${JOB_NAME}.xml"
JENKINS_ADMIN_ID="${JENKINS_ADMIN_ID:-admin}"

python3 - "$PIPELINE_FILE" "$JOB_XML" <<'PY'
import sys
from pathlib import Path

pipeline = Path(sys.argv[1]).read_text()
xml = f'''<?xml version='1.1' encoding='UTF-8'?>
<flow-definition plugin="workflow-job">
  <description>Build, push and deploy testenv on GitHub push</description>
  <keepDependencies>false</keepDependencies>
  <properties/>
  <definition class="org.jenkinsci.plugins.workflow.cps.CpsFlowDefinition" plugin="workflow-cps">
    <script><![CDATA[{pipeline}]]></script>
    <sandbox>true</sandbox>
  </definition>
  <triggers/>
  <disabled>false</disabled>
</flow-definition>
'''
Path(sys.argv[2]).write_text(xml)
print(f"wrote {sys.argv[2]}")
PY

# Download the Jenkins CLI jar and write the auth file inside the container.
docker compose exec -T \
  -e JENKINS_ADMIN_ID="$JENKINS_ADMIN_ID" \
  -e JENKINS_ADMIN_PASSWORD="$JENKINS_ADMIN_PASSWORD" \
  jenkins sh -c '
    set -eu
    [ -f /tmp/jenkins-cli.jar ] || curl -fsS http://127.0.0.1:8080/jnlpJars/jenkins-cli.jar -o /tmp/jenkins-cli.jar
    printf "%s\n" "$JENKINS_ADMIN_ID:$JENKINS_ADMIN_PASSWORD" > /tmp/jenkins-cli-auth
    chmod 600 /tmp/jenkins-cli-auth
  '

if docker compose exec -T -e JOB_NAME="$JOB_NAME" jenkins sh -c '
  java -jar /tmp/jenkins-cli.jar -s http://127.0.0.1:8080/ \
    -auth @/tmp/jenkins-cli-auth -http get-job "$JOB_NAME" >/dev/null 2>&1
'; then
  ACTION="update-job"
else
  ACTION="create-job"
fi

docker compose exec -T -e JOB_NAME="$JOB_NAME" jenkins sh -c "
  java -jar /tmp/jenkins-cli.jar -s http://127.0.0.1:8080/ \
    -auth @/tmp/jenkins-cli-auth -http $ACTION \"\$JOB_NAME\"
" < "$JOB_XML"

echo "Jenkins job '$JOB_NAME' is ready."
echo "Run it once to activate the webhook trigger:"
echo "  make trigger"
echo
echo "GitHub webhook URL (add to ${GITHUB_REPO_URL:-https://github.com/quocnhu/testenv.git}):"
echo "  https://${APP_DOMAIN:-quocnhu.online}/generic-webhook-trigger/invoke?token=${TESTENV_WEBHOOK_TOKEN}"
echo
echo "Jenkins URL: ${JENKINS_BASE_URL:-http://192.168.100.200:8081/}"
