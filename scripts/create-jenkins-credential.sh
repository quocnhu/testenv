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

JENKINS_ADMIN_ID="${JENKINS_ADMIN_ID:-admin}"

usage() {
  cat <<'EOF'
Usage:
  create-jenkins-credential.sh --id <id> --type username-password \
      --username <user> --password-file <file> [--description <text>]
  create-jenkins-credential.sh --id <id> --type secret \
      --secret-file <file> [--description <text>]
  create-jenkins-credential.sh --id <id> --delete

The secret is read from a file so it does not appear in shell history or
process arguments. The script is executed through the Jenkins CLI `groovy`
command and replaces an existing credential with the same id.
EOF
}

ID=""
TYPE="username-password"
USERNAME=""
DESCRIPTION=""
PASSWORD_FILE=""
SECRET_FILE=""
DELETE=0

while [ $# -gt 0 ]; do
  case "$1" in
    --id) ID="${2:-}"; shift 2 ;;
    --type) TYPE="${2:-}"; shift 2 ;;
    --username) USERNAME="${2:-}"; shift 2 ;;
    --description) DESCRIPTION="${2:-}"; shift 2 ;;
    --password-file) PASSWORD_FILE="${2:-}"; shift 2 ;;
    --secret-file) SECRET_FILE="${2:-}"; shift 2 ;;
    --delete) DELETE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage; exit 2 ;;
  esac
done

[ -n "$ID" ] || { usage; exit 2; }
[ -n "$DESCRIPTION" ] || DESCRIPTION="$ID"

b64() {
  printf '%s' "$1" | base64 | tr -d '\n'
}

prepare_cli() {
  docker compose exec -T \
    -e JENKINS_ADMIN_ID="$JENKINS_ADMIN_ID" \
    -e JENKINS_ADMIN_PASSWORD="$JENKINS_ADMIN_PASSWORD" \
    jenkins sh -c '
      set -eu
      [ -f /tmp/jenkins-cli.jar ] || curl -fsS http://127.0.0.1:8080/jnlpJars/jenkins-cli.jar -o /tmp/jenkins-cli.jar
      printf "%s\n" "$JENKINS_ADMIN_ID:$JENKINS_ADMIN_PASSWORD" > /tmp/jenkins-cli-auth
      chmod 600 /tmp/jenkins-cli-auth
    '
}

run_groovy() {
  docker compose exec -T jenkins sh -c '
    java -jar /tmp/jenkins-cli.jar -s http://127.0.0.1:8080/ \
      -auth @/tmp/jenkins-cli-auth -http groovy =
  '
}

prepare_cli

if [ "$DELETE" = "1" ]; then
  script=$(cat <<EOF
import com.cloudbees.plugins.credentials.*
import com.cloudbees.plugins.credentials.domains.Domain

def id = new String('$(b64 "$ID")'.decodeBase64())
def store = SystemCredentialsProvider.getInstance().getStore()
def domain = Domain.global()
def existing = store.getCredentials(domain).find { it.id == id }
if (existing) {
  store.removeCredentials(domain, existing)
  println "credential \${id} deleted"
} else {
  println "credential \${id} not found"
}
EOF
)
else
  case "$TYPE" in
    username-password)
      [ -n "$USERNAME" ] || { echo "--username is required" >&2; exit 2; }
      [ -n "$PASSWORD_FILE" ] || { echo "--password-file is required" >&2; exit 2; }
      [ -f "$PASSWORD_FILE" ] || { echo "Password file not found: $PASSWORD_FILE" >&2; exit 1; }
      PASSWORD="$(<"$PASSWORD_FILE")"
      script=$(cat <<EOF
import com.cloudbees.plugins.credentials.*
import com.cloudbees.plugins.credentials.domains.Domain
import com.cloudbees.plugins.credentials.impl.UsernamePasswordCredentialsImpl

def id = new String('$(b64 "$ID")'.decodeBase64())
def desc = new String('$(b64 "$DESCRIPTION")'.decodeBase64())
def username = new String('$(b64 "$USERNAME")'.decodeBase64())
def password = new String('$(b64 "$PASSWORD")'.decodeBase64())
def store = SystemCredentialsProvider.getInstance().getStore()
def domain = Domain.global()
def existing = store.getCredentials(domain).find { it.id == id }
if (existing) {
  store.removeCredentials(domain, existing)
}
store.addCredentials(domain, new UsernamePasswordCredentialsImpl(
  CredentialsScope.GLOBAL, id, desc, username, password))
println "credential \${id} ready"
EOF
)
      ;;
    secret)
      [ -n "$SECRET_FILE" ] || { echo "--secret-file is required" >&2; exit 2; }
      [ -f "$SECRET_FILE" ] || { echo "Secret file not found: $SECRET_FILE" >&2; exit 1; }
      SECRET_VALUE="$(<"$SECRET_FILE")"
      script=$(cat <<EOF
import com.cloudbees.plugins.credentials.*
import com.cloudbees.plugins.credentials.domains.Domain
import hudson.util.Secret
import org.jenkinsci.plugins.plaincredentials.impl.StringCredentialsImpl

def id = new String('$(b64 "$ID")'.decodeBase64())
def desc = new String('$(b64 "$DESCRIPTION")'.decodeBase64())
def value = new String('$(b64 "$SECRET_VALUE")'.decodeBase64())
def store = SystemCredentialsProvider.getInstance().getStore()
def domain = Domain.global()
def existing = store.getCredentials(domain).find { it.id == id }
if (existing) {
  store.removeCredentials(domain, existing)
}
store.addCredentials(domain, new StringCredentialsImpl(
  CredentialsScope.GLOBAL, id, desc, Secret.fromString(value)))
println "credential \${id} ready"
EOF
)
      ;;
    *)
      echo "Unsupported --type: $TYPE (use username-password or secret)" >&2
      exit 2
      ;;
  esac
fi

printf '%s\n' "$script" | run_groovy
