# Jenkins deploy flow

_Last verified: 2026-12-04._

Quick reference for the testenv CI/CD setup. The same details are in
`README.md`, `STATUS.md`, and `jenkins/README.md`.

## Current state

- Jenkins: `http://192.168.100.200:8081/` (LAN only)
  - user `admin`; password in `testenv/.env` (`JENKINS_ADMIN_PASSWORD`)
- Jenkins job: `testenv-ci`
- Pipeline: `jenkins/pipelines/testenv-ci.yaml` (YAML, Pipeline As YAML plugin)
- Jenkins configuration: `jenkins/casc/jenkins.yaml` (Configuration as Code)
- Builds **#10 and #13 SUCCESS** (2026-12-04): checkout, build, push `latest` +
  `build-<N>`, deploy and smoke test all passed.
- GitHub repository `quocnhu/testenv` exists and the old split repositories
  were deleted.
- GitHub webhook exists on `quocnhu/testenv` and now uses
  `Content-Type: application/json`; the webhook token is stored in the Jenkins
  job and in `testenv/.env`. With the old `form` content type Jenkins received
  an empty `ref` and returned `triggered:false`.
- Cloudflare: the old tunnels and DNS records were removed, then a fresh
  `testenv` tunnel was created with apex/www CNAMEs and ingress
  `http://nginx:80`. Public health/API return 200. `DEPLOY_CLOUDFLARE=true`
  starts the `cloudflared` and `certbot` profile services.

## Single repository (monorepo)

The project lives in one repository (`GITHUB_REPO_URL`, default
`https://github.com/quocnhu/testenv.git`). It contains `backend/`, `frontend/`,
`deploy/`, `jenkins/` and `docker-compose.yml`. One push to `main` triggers one
Jenkins build, which builds both images and deploys the stack.

The old `testbackend26` / `testfrontend26` repos are no longer used. They can
be deleted with `scripts/github-bootstrap.sh` once a GitHub token is set.

## One-deploy flow

```text
GitHub push to main
  -> https://<APP_DOMAIN>/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>
  -> nginx (POST-only proxy)
  -> Jenkins testenv-ci (YAML pipeline)
  -> checkout the single testenv repo (GITHUB_REPO_URL)
  -> build ./backend + ./frontend (latest + build-<N>)
  -> push both tags to Docker Hub
  -> sync the clean host checkout
  -> docker compose pull backend frontend
  -> docker compose up -d --wait --no-deps backend frontend nginx
  -> health + /api/hello smoke test
```

Jenkins is **excluded** from the deploy list so a build never restarts its own
container. Update Jenkins separately:

```bash
docker compose build jenkins
docker compose up -d jenkins
./scripts/create-jenkins-job.sh
```

## Commands

```bash
cd "testenv"

./scripts/create-jenkins-job.sh   # create/update testenv-ci (YAML pipeline)
./scripts/trigger-jenkins.sh      # run testenv-ci manually
./scripts/smoke-test.sh           # internal health/API check
./scripts/create-github-webhook.sh  # create/update the GitHub webhook
./scripts/github-bootstrap.sh     # delete old repos, create/push the monorepo
docker compose up -d              # start the application stack
docker compose logs -f --tail=100
```

`github-bootstrap.sh` needs `GITHUB_TOKEN` in `testenv/.env`. The token needs
classic `repo` + `delete_repo` + `admin:repo_hook`, or equivalent fine-grained
permissions. The script only deletes `testbackend26` / `testfrontend26` when
`DELETE_OLD_REPOS=true` (the default).

## YAML pipeline

The job is created from `jenkins/pipelines/testenv-ci.yaml`; the setup script
substitutes `__REPO_URL__` and `__WEBHOOK_TOKEN__` from `.env` and writes a
Jenkins job using `PipelineAsYamlScriptFlowDefinition`. The pipeline calls the
shell steps in `scripts/ci/`:

| Script | Purpose |
| --- | --- |
| `scripts/ci/build.sh` | build backend/frontend images |
| `scripts/ci/push.sh` | push `latest` + `build-<N>` |
| `scripts/ci/sync-deploy-checkout.sh` | sync the clean host checkout |
| `scripts/ci/deploy.sh` | pull and recreate the app services |
| `scripts/ci/smoke-test.sh` | internal health and `/api/hello` |

The sync step skips the reset when the host checkout is dirty, on another
branch, or has unpushed commits. In that case the images still deploy with the
current compose files.

## GitHub webhook

Add this to the single repository in `GITHUB_REPO_URL`
(default `https://github.com/quocnhu/testenv.git`):

- Settings → Webhooks → Add webhook
- Payload URL:
  ```text
  https://<APP_DOMAIN>/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>
  ```
- Content type: `application/json`
- Event: Just the push event
- Active: checked

Or set a GitHub token in `testenv/.env` and run:

```env
GITHUB_TOKEN=...
```

```bash
./scripts/create-github-webhook.sh
./scripts/create-github-webhook.sh --dry-run
```

The token needs classic `admin:repo_hook` (or `repo`) scope, or fine-grained
**Webhooks: read/write** access. Jenkins only triggers for `refs/heads/main`.

### Cloudflare WAF allowlist

The zone has an account-level IP list named `github_webhooks` containing the
GitHub hook ranges from `https://api.github.com/meta` (`hooks`), plus a custom
WAF rule:

```text
((http.request.uri.path contains "/generic-webhook-trigger/")
 or (http.request.uri.path contains "/github-webhook/"))
and not (ip.src in $github_webhooks)
```

Action: **Block**. Non-GitHub requests therefore get a Cloudflare 403 before
nginx. Use `./scripts/trigger-jenkins.sh` for manual builds; a manual `curl`
to the public webhook URL will be blocked by design.

GitHub occasionally changes its hook ranges. Refresh the list from
`https://api.github.com/meta` if webhook deliveries start failing with 403.

## Cloudflare (optional)

Cloudflare is optional. The `cloudflared` and `certbot` services are in the
`cloudflare` profile. The deployed `.env` currently sets
`DEPLOY_CLOUDFLARE=true`, so the Jenkins deploy starts them; set it to `false`
for a LAN-only stack. With Cloudflare disabled, nginx serves its self-signed
SAN certificate for LAN HTTPS.

To rebuild or create a new tunnel later:

1. Create the tunnel and DNS record in the Cloudflare dashboard or with `cf`.
2. Set `TUNNEL_TOKEN`, `CF_API_TOKEN`, `CERTBOT_EMAIL` and
   `DEPLOY_CLOUDFLARE=true` in `.env`.
3. Start the profile:
   ```bash
   docker compose --profile cloudflare up -d cloudflared certbot
   ```

## Key files

| File | Purpose |
| --- | --- |
| `docker-compose.yml` | backend/frontend/nginx/jenkins + optional certbot/cloudflared profile |
| `deploy/nginx/default.conf` | HTTPS, redirects, webhook routes |
| `deploy/nginx/bootstrap.sh` | self-signed/LE certificate handling |
| `deploy/certbot/entrypoint.sh` | optional Cloudflare DNS-01 issue/renew |
| `jenkins/Dockerfile` | Jenkins + Docker CLI/Compose + plugins |
| `jenkins/plugins.txt` | includes Pipeline As YAML + Configuration as Code |
| `jenkins/casc/jenkins.yaml` | admin user, URL and security realm |
| `jenkins/pipelines/testenv-ci.yaml` | CI/CD pipeline (YAML, no Groovy) |
| `scripts/create-jenkins-job.sh` | create/update the job |
| `scripts/trigger-jenkins.sh` | trigger the job |
| `scripts/create-jenkins-credential.sh` | create/delete Jenkins credentials |
| `scripts/create-github-webhook.sh` | GitHub API webhook setup |
| `scripts/github-bootstrap.sh` | delete old repos, create/push the monorepo |
| `scripts/smoke-test.sh` | smoke test |

## Security notes

- Jenkins is LAN-only and has the host Docker socket; keep it admin-only.
- Only `/generic-webhook-trigger/` and `/github-webhook/` are exposed through
  nginx; both are POST-only and protected by the webhook token.
- Keep `.env` private; it contains the Jenkins password, optional tunnel
  credentials, webhook token, and optionally a GitHub token.
- The old root `cloudflared.service` still retries a deleted tunnel token.
  Disable it with:
  ```bash
  sudo systemctl disable --now cloudflared
  ```
