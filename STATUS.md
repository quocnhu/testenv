# testenv quick status

_Last verified: 2026-12-04._

Full Jenkins/webhook/deploy reference: `JENKINS_DEPLOY.md`.

## What it is

Minimal no-database demo:

- `backend/`: NestJS on `4100`; `GET /`, `GET /hello`, `GET /countdown`, `GET /weather` (Open-Meteo), picture upload/read (`GET /drive/files`, `POST /drive/upload`, `GET /drive/files/:name`).
- `frontend/`: Next.js on `3100`; calls same-origin `/api/*`, shows live weather from `/api/weather`, uploads through `/api/drive/upload`, previews from `/drive/<name>`.
- Browser never calls the backend directly; nginx proxies `/` and `/api/*` to frontend, serves `/drive/` from the shared volume.

## Current state

- The application stack is running: `backend`, `frontend`, `nginx`, `cloudflared` and `jenkins` are healthy.
- Cloudflare was rebuilt cleanly: the old tunnels and stale DNS records were removed, then a fresh `testenv` tunnel (`d7aade90-72a6-488a-a98d-0af4e16480ac`) was created with apex/www CNAMEs and ingress `http://nginx:80`. Public health/API return 200. Backups are in `/tmp/cloudflare-dns-backup-*.json` and `~/.cloudflared/backup-*`.
- A Cloudflare WAF allowlist protects the webhook: account IP list `github_webhooks` (GitHub `hooks` CIDRs from `https://api.github.com/meta`) and custom rule `GitHub webhook allowlist` block non-GitHub IPs for `/generic-webhook-trigger/` and `/github-webhook/`. Manual requests from the host return 403; use `./scripts/trigger-jenkins.sh` for manual builds.
- Cloudflare is enabled (`DEPLOY_CLOUDFLARE=true`); `certbot` and `cloudflared` remain in the optional `cloudflare` Compose profile.
- Jenkins is running at `http://192.168.100.200:8081/` with the new YAML pipeline job `testenv-ci`; the Generic Webhook Trigger is active.
- GitHub: `quocnhu/testenv` exists (public), the webhook is configured, and the old `testbackend26` / `testfrontend26` repositories were deleted.
- Jenkins builds **#10 and #13 SUCCESS** built/pushed `latest` + `build-<N>`, deployed the stack, and passed the smoke test. The GitHub webhook was switched from `form` to `application/json` so Jenkins receives the push `ref`.

## Required env

- Compose root `.env`: `APP_DOMAIN`, `CERTBOT_EMAIL`, `DEPLOY_CLOUDFLARE` (default `false`), `CF_API_TOKEN`, `LAN_IP`, `TUNNEL_TOKEN`, optional `BACKEND_TAG`, `FRONTEND_TAG` (default `latest`), `JENKINS_ADMIN_ID`, `JENKINS_ADMIN_PASSWORD`, `JENKINS_BASE_URL`, `JENKINS_BIND_IP`, `JENKINS_PORT`, `DOCKER_GID`, `DOCKER_CONFIG_DIR`, `TESTENV_DIR`, `TESTENV_WEBHOOK_TOKEN`, `GITHUB_REPO_URL`.
- `backend/.env` (local): `PORT=4100`, `CORS_ORIGINS=https://quocnhu.online,https://www.quocnhu.online,http://frontend:3100`, optional `DRIVE_DIR=./drive`.
- Frontend runtime in Docker: `API_URL=http://backend:4100`.

## Compose layout

- Only `nginx` publishes `80/443`. `backend`/`frontend` use `expose` only.
- Images: `nquocnhu95it/testbackend26:${BACKEND_TAG:-latest}`, `nquocnhu95it/testfrontend26:${FRONTEND_TAG:-latest}`.
- Nginx uses a single config: `deploy/nginx/default.conf`.
- `deploy/nginx/bootstrap.sh` creates a 30-day self-signed cert with SANs for `quocnhu.online`, `www.quocnhu.online`, `127.0.0.1` and `LAN_IP`; with the Cloudflare profile it copies the Let's Encrypt cert from `/etc/letsencrypt/live/$APP_DOMAIN` when present.
- `certbot` and `cloudflared` are optional and only start with `docker compose --profile cloudflare ...`.
- `jenkins` is a LAN-only CI/CD service built from `jenkins/Dockerfile`; it publishes `${JENKINS_BIND_IP}:${JENKINS_PORT}` (default `192.168.100.200:8081`), keeps jobs in `testenv_jenkins_home`, mounts `/var/run/docker.sock` and the host `DOCKER_CONFIG_DIR`, and installs the plugins in `jenkins/plugins.txt` (including Pipeline As YAML, Configuration as Code and Generic Webhook Trigger). Admin credentials and URL come from `jenkins/casc/jenkins.yaml`; there is no Groovy init script.
- `testenv-ci` pipeline (`jenkins/pipelines/testenv-ci.yaml`, created with `./scripts/create-jenkins-job.sh`): GitHub push → checkout the single `GITHUB_REPO_URL` repository → build `./backend` and `./frontend` (`latest` + `build-<N>`) → push to Docker Hub → sync the clean host checkout (`$TESTENV_WORKDIR`) → `docker compose pull` + `up -d --wait --no-deps backend frontend nginx` → health/API smoke test.
- The YAML pipeline completed a full build (#10 SUCCESS): checkout, both image builds, Docker Hub push (`latest` + `build-10`), deploy and smoke test passed.
- nginx proxies only `/generic-webhook-trigger/` and `/github-webhook/` to Jenkins (POST only, 25 MB body). Webhook: `https://<APP_DOMAIN>/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>`; Jenkins filters `refs/heads/main`.
- Repo layout: the project is a single monorepo. The old split repositories (`testbackend26`, `testfrontend26`) are no longer used by Jenkins.
- Volumes: `testenv_certbot_conf`, `testenv_drive_data`, `testenv_jenkins_home`.

## Verify quickly

```bash
cd "testenv"
docker compose config --quiet
./scripts/create-jenkins-job.sh
./scripts/trigger-jenkins.sh
./scripts/smoke-test.sh
```

The Jenkins job must run once after `./scripts/create-jenkins-job.sh` to
activate the Generic Webhook Trigger. After that, a push to `main` on the
single testenv repository triggers the full build/push/deploy pipeline.

## Notes

- Public TLS is optional; if Cloudflare is re-enabled, certbot/Let's Encrypt is only needed for a real certificate on the nginx origin.
- The old root `cloudflared.service` still retries a deleted tunnel token; it is unused and can be disabled with `sudo systemctl disable --now cloudflared`.
- For LAN HTTPS without browser warnings, add the nginx fallback certificate to the client trust store.
