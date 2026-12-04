# Jenkins deploy flow

_Last verified: 2026-12-04._

This is the quick reference for the testenv CI/CD setup. The same details are
in `README.md`, `STATUS.md`, and `jenkins/README.md`.

## Current state

- Jenkins: `http://192.168.100.200:8081/` (LAN only)
  - user `admin`; password in `testenv/.env` (`JENKINS_ADMIN_PASSWORD`)
- Jenkins job: `testenv-ci`
- Verified builds: **#4–#9 SUCCESS**
- Webhook-triggered builds: **#5, #7, #9 SUCCESS**
- Docker Hub: `latest` + `build-4` … `build-9` for both images
- Public site: `https://quocnhu.online` (Cloudflare edge TLS)
- LAN site: `https://192.168.100.200` (self-signed SAN cert)
- GitHub webhook: endpoint ready and verified with a simulated push; the
  actual repo webhook is **pending** because `GITHUB_TOKEN` is empty.

## Single repository (monorepo)

The project lives in one repository (`GITHUB_REPO_URL`, default
`https://github.com/quocnhu/testenv.git`). It contains `backend/`, `frontend/`,
`deploy/`, `jenkins/` and `docker-compose.yml`. One push to `main` triggers one
Jenkins build, which builds both images and deploys the stack.

The old `testbackend26` / `testfrontend26` repos are no longer checked out by
`testenv-ci`; archive or delete them (and their webhooks) once the monorepo is
live.

## One-deploy flow

```text
GitHub push to main
  -> https://quocnhu.online/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>
  -> nginx (POST-only proxy)
  -> Jenkins testenv-ci
  -> checkout the single testenv repo (GITHUB_REPO_URL)
  -> build ./backend + ./frontend (latest + build-<N>)
  -> push both tags to Docker Hub
  -> docker compose pull backend frontend
  -> docker compose up -d --wait --no-deps backend frontend nginx cloudflared certbot
  -> health + /api/hello smoke test
```

Jenkins is **excluded** from the deploy list so a build never restarts its own
container. Update Jenkins separately:

```bash
make build                 # rebuild jenkins image
docker compose up -d jenkins
make jenkins-job           # update job/pipeline/trigger
```

## Commands

```bash
cd "testenv"

make jenkins-job           # create/update testenv-ci + GenericTrigger
make trigger               # run testenv-ci manually
make smoke                 # public health + API check
make github-webhook        # create/update the GitHub webhook (needs GITHUB_TOKEN)
make up                    # start the full stack
make logs                  # follow logs
```

Credentials:

```bash
./scripts/create-jenkins-credential.sh --id dockerhub \
  --username nquocnhu95it --password-file /path/to/dockerhub-token

./scripts/create-jenkins-credential.sh --id github-token \
  --type secret --secret-file /path/to/github-token

./scripts/create-jenkins-credential.sh --id dockerhub --delete
```

- Docker Hub auth is normally handled by mounting the host
  `~/.docker/config.json` (`DOCKER_CONFIG_DIR`); a Jenkins Docker Hub
  credential is optional.
- The Jenkins `groovy` CLI command is enabled; the credential script uses it.
  Create/delete was verified with temporary credentials.

## GitHub webhook (remaining step)

Add this to the single repository in `GITHUB_REPO_URL`
(default `https://github.com/quocnhu/testenv.git`):

- Settings → Webhooks → Add webhook
- Payload URL:
  ```text
  https://quocnhu.online/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>
  ```
- Content type: `application/json`
- Event: Just the push event
- Active: checked

Or set a GitHub token in `testenv/.env` and run:

```env
GITHUB_TOKEN=...
```

```bash
make github-webhook
./scripts/create-github-webhook.sh --dry-run
```

The token needs classic `admin:repo_hook` (or `repo`) scope, or fine-grained
**Webhooks: read/write** access. Jenkins only triggers for `refs/heads/main`.

## Key files

| File | Purpose |
| --- | --- |
| `docker-compose.yml` | backend/frontend/nginx/certbot/cloudflared/jenkins |
| `deploy/nginx/default.conf` | HTTPS, redirects, webhook routes |
| `deploy/nginx/bootstrap.sh` | self-signed/LE certificate handling |
| `deploy/certbot/entrypoint.sh` | Cloudflare DNS-01 issue/renew |
| `jenkins/Dockerfile` | Jenkins + Docker CLI/Compose + plugins |
| `jenkins/plugins.txt` | includes Generic Webhook Trigger |
| `jenkins/init.groovy.d/01-admin.groovy` | admin bootstrap |
| `jenkins/pipelines/testenv-ci.groovy` | CI/CD pipeline |
| `scripts/create-jenkins-job.sh` | create/update the job |
| `scripts/create-jenkins-credential.sh` | create/delete Jenkins credentials |
| `scripts/create-github-webhook.sh` | GitHub API webhook setup |
| `scripts/smoke-test.sh` | public health/API smoke test |
| `Makefile` | up/build/jenkins-job/trigger/github-webhook/smoke |

## Security notes

- Jenkins is LAN-only and has the host Docker socket; keep it admin-only.
- Only `/generic-webhook-trigger/` and `/github-webhook/` are exposed through
  nginx; both are POST-only and protected by the webhook token.
- Keep `.env` private; it contains the Jenkins password, tunnel token, webhook
  token, and optionally a GitHub token.
- The old root `cloudflared.service` is unused and can be disabled with
  `sudo systemctl disable --now cloudflared`.
