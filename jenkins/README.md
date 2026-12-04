# Jenkins

Jenkins is part of the testenv Compose stack and runs the CI/CD pipeline:
build the backend/frontend images from one repository, push them to Docker Hub,
sync the deployment checkout and recreate the application stack.

## Access

- URL: `http://192.168.100.200:8081/` (LAN only by default)
- Admin user: `JENKINS_ADMIN_ID` from `testenv/.env` (default `admin`)
- Password: `JENKINS_ADMIN_PASSWORD` from `testenv/.env`
- The root URL is set from `JENKINS_BASE_URL`.

The admin account, URL and security realm are defined in
`casc/jenkins.yaml` and applied by the Configuration as Code plugin. There is
no Jenkins Groovy init script. The container publishes `8081` only on
`JENKINS_BIND_IP` and is not exposed through Cloudflare by default.

## What is installed

- Jenkins LTS with the plugins in `plugins.txt`: Git, Pipeline, Docker
  Pipeline, Credentials Binding, SSH Agent, GitHub, Stage View, Timestamper,
  Workspace Cleanup, Build Timeout, Generic Webhook Trigger, Pipeline As YAML
  and Configuration as Code.
- Docker CLI 28.5.2 and Docker Compose v2.40.3, Git, OpenSSH client, curl.
- The host Docker socket is mounted at `/var/run/docker.sock`, so Jenkins can
  build/run containers with the host daemon.
- The host `~/.docker/config.json` is mounted read-only at
  `/var/jenkins_home/.docker`, so `docker push` reuses the host Docker Hub
  login. Configure the path with `DOCKER_CONFIG_DIR` when moving hosts.

`DOCKER_GID` in `testenv/.env` must match the host socket group:

```bash
stat -c '%g' /var/run/docker.sock
```

## Build / update

```bash
cd "testenv"
docker compose build jenkins
docker compose up -d jenkins
docker compose logs -f jenkins
```

The `jenkins_home` volume keeps jobs, credentials and build history. Changing
the admin password in `.env` later does not reset an existing account; use
**Manage Jenkins → Users** or remove the volume for a fresh install.

## YAML pipeline (`testenv-ci`)

The pipeline is defined in `pipelines/testenv-ci.yaml` and uses the
**Pipeline As YAML** plugin. It is not a Groovy Jenkinsfile.

```bash
./scripts/create-jenkins-job.sh   # create/update the testenv-ci job
./scripts/trigger-jenkins.sh      # first run activates the webhook trigger
```

Flow on a push to `main`:

1. Check out the single monorepo (`GITHUB_REPO_URL`).
2. Build `./backend` and `./frontend` images tagged `latest` and
   `build-<BUILD_NUMBER>`.
3. Push both tags to Docker Hub.
4. Sync the clean host deployment checkout (`$TESTENV_WORKDIR`).
5. Pull and recreate `backend`, `frontend` and `nginx` with Compose.
6. Run the internal health and `/api/hello` smoke tests.

The pipeline shell steps are in `../scripts/ci/`. `DEPLOY_CLOUDFLARE=true`
includes the `cloudflared` and `certbot` profile services; set it to `false`
for a LAN-only deploy.

## GitHub webhook

Add this to the single testenv repository:

- Payload URL: `https://<APP_DOMAIN>/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>`
- Content type: `application/json` (required; `form` makes the GenericTrigger
  resolve an empty `ref`)
- Event: **Just the push event**
- Jenkins only accepts `refs/heads/main`

`TESTENV_WEBHOOK_TOKEN` is stored in `testenv/.env`. nginx only proxies the
webhook paths (`/generic-webhook-trigger/`, `/github-webhook/`); the Jenkins UI
stays LAN-only. Cloudflare WAF also blocks non-GitHub source IPs for those
paths using the `github_webhooks` IP list (from `https://api.github.com/meta`).

The GitHub **repository** webhook is not a Jenkins setting. Use the GitHub API
with `GITHUB_TOKEN`:

```env
GITHUB_TOKEN=...
```

```bash
./scripts/create-github-webhook.sh
./scripts/create-github-webhook.sh --dry-run
```

The token needs classic `admin:repo_hook` (or `repo`) scope, or fine-grained
**Webhooks: read/write** access.

## Jenkins credentials

The Jenkins CLI (`/tmp/jenkins-cli.jar` inside the container) configures
credentials:

```bash
./scripts/create-jenkins-credential.sh --id dockerhub \
  --username nquocnhu95it --password-file /path/to/dockerhub-token

./scripts/create-jenkins-credential.sh --id github-token \
  --type secret --secret-file /path/to/github-token

./scripts/create-jenkins-credential.sh --id dockerhub --delete
```

Docker Hub auth is normally handled by the mounted host Docker config, so the
`dockerhub` credential is optional.

## Exposing Jenkins to the internet

Do not expose port `8081` directly. If remote access is needed:

1. Add a Cloudflare Tunnel public hostname (for example
   `jenkins.quocnhu.online`) pointing to `http://jenkins:8080`.
2. Put the hostname behind **Cloudflare Access** (Zero Trust) with an email
   or SSO policy.
3. Keep Jenkins authentication enabled and use strong credentials.

The Jenkins container has access to the host Docker socket, so treating it as
an admin-only service is important.
