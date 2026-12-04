# testenv quick status

_Last verified: 2026-12-04._

Full Jenkins/webhook/deploy reference: `JENKINS_DEPLOY.md`.

## What it is

Minimal no-database demo:

- `backend/`: NestJS on `4100`; `GET /`, `GET /hello`, `GET /countdown`, picture upload/read (`GET /drive/files`, `POST /drive/upload`, `GET /drive/files/:name`).
- `frontend/`: Next.js on `3100`; calls same-origin `/api/*`, uploads through `/api/drive/upload`, previews from `/drive/<name>`.
- Browser never calls the backend directly; nginx proxies `/` and `/api/*` to frontend, serves `/drive/` from the shared volume.

## Live deployment (verified)

- Public URL: `https://quocnhu.online` and `https://www.quocnhu.online` (HTTP 200, valid Cloudflare edge certificate).
- Cloudflare Tunnel `testenv` (`fd14847f-4ee4-421c-bcef-47af638f55f0`) runs as `testenv-cloudflared-1` on the Compose `testenv` network, ingress `quocnhu.online` / `www.quocnhu.online` -> `http://nginx:80`.
- DNS: both hostnames are proxied CNAMEs to `fd14847f-4ee4-421c-bcef-47af638f55f0.cfargotunnel.com`.
- `nginx` is healthy on host `80/443`; `backend` and `frontend` are healthy and only use `expose`.
- Plain HTTP is redirected to HTTPS (`http://...` → 301) for the domain and for direct LAN/IP access; Cloudflare Tunnel HTTPS requests are proxied (detected via `X-Forwarded-Proto: https`) so the redirect does not loop.
- Check: `curl -s https://quocnhu.online/.well-known/health` -> `ok`; `/api/hello` returns the NestJS JSON; `/api/drive/files` works; upload/read through `/drive/<name>` returns identical bytes.
- LAN: `http://192.168.100.200/` works. `https://192.168.100.200/` uses the self-signed fallback (SAN includes `IP:192.168.100.200`), so browsers show a self-signed warning until a locally trusted certificate is installed. Using `https://quocnhu.online` from the LAN goes through Cloudflare and has a valid certificate.

## Required env

- Compose root `.env`: `APP_DOMAIN`, `CERTBOT_EMAIL`, `CF_API_TOKEN` (optional now), `LAN_IP`, `TUNNEL_TOKEN`, optional `BACKEND_TAG`, `FRONTEND_TAG` (default `latest`), `JENKINS_ADMIN_ID`, `JENKINS_ADMIN_PASSWORD`, `JENKINS_BASE_URL`, `JENKINS_BIND_IP`, `JENKINS_PORT`, `DOCKER_GID`, `DOCKER_CONFIG_DIR`, `TESTENV_DIR`, `TESTENV_WEBHOOK_TOKEN`, `GITHUB_REPO_URL`.
- `backend/.env` (local): `PORT=4100`, `CORS_ORIGINS=https://quocnhu.online,https://www.quocnhu.online,http://frontend:3100`, optional `DRIVE_DIR=./drive`.
- Frontend runtime in Docker: `API_URL=http://backend:4100`.

## Compose layout

- Only `nginx` publishes `80/443`. `backend`/`frontend` use `expose` only.
- Images: `nquocnhu95it/testbackend26:${BACKEND_TAG:-latest}`, `nquocnhu95it/testfrontend26:${FRONTEND_TAG:-latest}`.
- Nginx uses a single config: `deploy/nginx/default.conf`.
- `deploy/nginx/bootstrap.sh` creates a 30-day self-signed cert with SANs for `quocnhu.online`, `www.quocnhu.online`, `127.0.0.1` and `LAN_IP`; it copies the Let's Encrypt cert from `/etc/letsencrypt/live/$APP_DOMAIN` when present and reloads nginx after changes.
- Certbot (`certbot/dns-cloudflare`) writes to `testenv_certbot_conf`. With no `CF_API_TOKEN`/`CERTBOT_EMAIL` it logs a clear message and idles instead of restart-looping.
- Cloudflare Tunnel is the `cloudflared` Compose service; `docker compose up -d` starts it with the rest of the stack.
- `jenkins` is a LAN-only CI/CD service built from `jenkins/Dockerfile`; it publishes `${JENKINS_BIND_IP}:${JENKINS_PORT}` (default `192.168.100.200:8081`), keeps jobs in `testenv_jenkins_home`, mounts `/var/run/docker.sock` and the host `DOCKER_CONFIG_DIR`, and preinstalls 85 plugins including Generic Webhook Trigger. The project directory is mounted at the same absolute path (`TESTENV_WORKDIR`). Admin credentials and root URL come from `.env`. Jenkins is not exposed through Cloudflare by default.
- `testenv-ci` pipeline (`jenkins/pipelines/testenv-ci.groovy`, created with `make jenkins-job`): GitHub push → checkout the single `GITHUB_REPO_URL` repository → build `./backend` and `./frontend` (`latest` + `build-<N>`) → push to Docker Hub → sync the clean host checkout (`$TESTENV_WORKDIR`) → `docker compose pull` + `up -d --wait --no-deps backend frontend nginx cloudflared certbot` → health/API smoke test. One deploy reconciles the whole Compose application stack; Jenkins is intentionally excluded so it cannot restart its own build (update Jenkins separately with `make build && docker compose up -d jenkins`). Verified builds #4–#9: SUCCESS (including webhook-triggered #5, #7, #9); Docker Hub shows `latest` plus `build-4`…`build-9`; the app stack stays healthy and Jenkins is not recreated. `make smoke` checks `https://quocnhu.online` health + `/api/hello`.
- nginx proxies only `/generic-webhook-trigger/` and `/github-webhook/` to Jenkins (POST only, 25 MB body). Webhook: `https://quocnhu.online/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>`; Jenkins filters `refs/heads/main`.
- Repo layout: the project is a single monorepo. The old split repositories (`testbackend26`, `testfrontend26`) are no longer used by Jenkins.
- Jenkins CLI automation: `scripts/create-jenkins-job.sh` (job + pipeline + trigger), `scripts/create-jenkins-credential.sh` (username/password or secret text via the CLI `groovy` command; create/delete verified with a temporary credential), and `scripts/create-github-webhook.sh` (`make github-webhook`; uses `GITHUB_REPO_URL` and the GitHub API and needs `GITHUB_TOKEN` in `.env`). `GITHUB_TOKEN` is currently empty, so the GitHub-side webhook still needs the token or manual UI setup.
- Volumes: `testenv_certbot_conf`, `testenv_drive_data`, `testenv_jenkins_home`.

## Verify quickly

```bash
cd "testenv"
docker compose config --quiet
curl -s https://quocnhu.online/.well-known/health
curl -s https://quocnhu.online/api/hello
curl -sk https://192.168.100.200/.well-known/health
curl -s http://192.168.100.200:8081/login >/dev/null   # Jenkins UI
make trigger                                           # run testenv-ci
make smoke                                             # public health + API
```

The Jenkins job must run once (`make trigger`) after `make jenkins-job` to
activate the Generic Webhook Trigger. After that, a push to `main` on the
single testenv repository triggers the full build/push/deploy pipeline.

## Notes

- Public TLS is terminated at Cloudflare; certbot/Let's Encrypt is only needed if you want a real certificate on the nginx origin (LAN domain access or direct HTTPS origin). Set `CF_API_TOKEN` (Zone.DNS:Edit for `quocnhu.online`) and recreate `certbot`.
- The old root `cloudflared.service` is still retrying a deleted tunnel token; it is unused and can be disabled with `sudo systemctl disable --now cloudflared`.
- For LAN HTTPS without browser warnings, either use `https://quocnhu.online` (Cloudflare edge cert) or add the nginx fallback certificate to the client trust store.
