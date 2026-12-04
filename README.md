# Testenv — Hello World

Minimal full-stack test:

- `backend/` — NestJS API on port `4100`
- `frontend/` — Next.js app on port `3100`, with a server-side `/api` proxy

No database.

## Project layout

```text
testenv/
  backend/                 NestJS API (Dockerfile + source)
  frontend/                Next.js app (Dockerfile + source)
  deploy/
    nginx/                 default.conf, bootstrap.sh
    certbot/               Cloudflare DNS-01 entrypoint
  jenkins/
    Dockerfile             Jenkins LTS + Docker CLI/Compose + plugins
    plugins.txt
    casc/jenkins.yaml      admin user, URL and security realm
    pipelines/             testenv-ci.yaml (YAML pipeline)
    README.md
  scripts/
    ci/                    pipeline shell steps (build/push/sync/deploy/smoke)
    create-jenkins-job.sh  create/update the testenv-ci job
    create-jenkins-credential.sh  add/remove Jenkins credentials
    create-github-webhook.sh    add/update the GitHub repo webhook
    github-bootstrap.sh    delete old repos, create/push the monorepo
    trigger-jenkins.sh     run testenv-ci
    smoke-test.sh
  docker-compose.yml
  .env / .env.example
  README.md
  STATUS.md
  JENKINS_DEPLOY.md        full Jenkins/webhook/deploy reference
  publish.sh
```

## Single repository

The whole `testenv/` folder is one Git repository. `GITHUB_REPO_URL` (default
`https://github.com/quocnhu/testenv.git`) is what Jenkins checks out on every
push to `main`; it builds `./backend` and `./frontend` from that checkout.
Do not initialize separate Git repositories inside `backend/` or `frontend/`.

## Run

Install once:

```bash
npm run install:all
```

Terminal 1:

```bash
npm run dev:backend
```

Terminal 2:

```bash
npm run dev:frontend
```

Open http://localhost:3100.

## Env

`backend/.env`:

```env
PORT=4100
CORS_ORIGINS=http://localhost:3100,http://127.0.0.1:3100
```

`CORS_ORIGINS` is the allow-list for direct browser → API calls. With the
Next.js `/api` proxy, requests stay same-origin, so CORS is not involved;
keep it set for direct API access. `PORT` and `CORS_ORIGINS` are required —
the backend refuses to start if either is missing.

Production values used in Docker:

```env
PORT=4100
CORS_ORIGINS=https://quocnhu.online,https://www.quocnhu.online
```

See `backend/.env.docker.example`.

`frontend/.env`:

```env
API_URL=http://localhost:4100
```

`API_URL` is **server-side only** and is required. The browser calls `/api/*`
on the Next.js origin, and `app/api/[...path]/route.ts` reads
`process.env.API_URL` at request time and forwards the call to the NestJS API.
This means:

- no `NEXT_PUBLIC_*` value is baked into the browser bundle
- changing `API_URL` only requires restarting/recreating the frontend
  container, not rebuilding it
- the browser never needs a direct route to the backend, and CORS is not
  involved

For Docker, set the frontend container's runtime environment to the internal
backend address:

```env
API_URL=http://backend:4100
```

The backend container needs its own required variables:

```env
PORT=4100
CORS_ORIGINS=https://quocnhu.online,https://www.quocnhu.online
```

See `frontend/.env.docker.example` and `backend/.env.docker.example`.

The Compose stack uses `deploy/nginx/*` for `quocnhu.online` and
`www.quocnhu.online`, forwarding `/` to `frontend:3100`; Next.js handles
`/api/*` internally. Cloudflare provides public DNS/TLS. Alternatively, nginx
can proxy `/api/` directly to `http://backend:4100/` (the trailing slash strips
`/api`), bypassing the Next.js proxy.

## Picture upload (drive)

The demo also exercises image uploads:

- browser uploads through `POST /api/drive/upload` (Next.js proxy → backend)
- the backend writes the image to its `drive` folder (`DRIVE_DIR`, default
  `./drive`, Docker `/app/drive`)
- the gallery lists files with `GET /api/drive/files`
- the browser loads each image from `/drive/<name>`; nginx serves that path
  directly from the shared `testenv_drive_data` volume, and in local dev the
  Next.js route `app/drive/[name]/route.ts` proxies it to the backend

Accepted types: PNG, JPEG, WebP, GIF. Maximum size: 10 MB (nginx allows 12 MB
through `/api/`). Uploaded files live in the named volume `drive_data`, mounted
read-write in `backend` and read-only in `nginx` at `/var/www/drive`; they
survive `docker compose down` and are removed by `docker compose down -v`.

Local dev: `backend/drive/` is git-ignored and created on first use.

## Docker Compose (quocnhu.online)

Public images:

- `nquocnhu95it/testbackend26:latest`
- `nquocnhu95it/testfrontend26:latest`

The Compose stack contains:

- `backend` — NestJS, `:4100` internal only (`expose`, no host port)
- `frontend` — Next.js, `:3100` internal only, proxies `/api/*` to backend
- `nginx` — only public entrypoint: `:80` and `:443`, upstream `frontend:3100`, static `/drive/`
- `certbot` — optional Let's Encrypt via Cloudflare DNS-01, `cloudflare` profile
- `cloudflared` — optional Cloudflare Tunnel, `cloudflare` profile
- `jenkins` — LAN-only CI/CD (Docker CLI + host Docker socket)

### 1. Configure

Copy `.env.example` to `.env` and fill:

```env
APP_DOMAIN=quocnhu.online
CERTBOT_EMAIL=you@example.com
DEPLOY_CLOUDFLARE=false
CF_API_TOKEN=
LAN_IP=192.168.100.200
TUNNEL_TOKEN=

JENKINS_ADMIN_ID=admin
JENKINS_ADMIN_PASSWORD=change-me
JENKINS_BASE_URL=http://192.168.100.200:8081/
JENKINS_BIND_IP=192.168.100.200
JENKINS_PORT=8081
DOCKER_GID=984

GITHUB_REPO_URL=https://github.com/quocnhu/testenv.git
```

`GITHUB_REPO_URL` is the single repository Jenkins checks out. It contains
`backend/`, `frontend/` and the deployment files; one push triggers one build
and one deploy.

Optional image tags (useful for Jenkins):

```env
BACKEND_TAG=latest
FRONTEND_TAG=latest
```

Set immutable tags (`sha-...`, build number) in CI/CD for reproducible deploys.

Cloudflare is optional and controlled by `DEPLOY_CLOUDFLARE`. Set it to
`false` for a LAN-only stack (nginx self-signed certificate), or `true` to
start the `cloudflared` and `certbot` profile services. The deployed `.env`
currently uses the clean `testenv` tunnel created on 2026-12-04, with apex/www
CNAMEs and ingress to `http://nginx:80`.

`CF_API_TOKEN` needs **Zone → DNS → Edit** for `quocnhu.online` if you also
want a real certificate on the nginx origin. DNS-01 lets the certificate be
issued while the domain is proxied through Cloudflare or behind a tunnel.
`TUNNEL_TOKEN` is the token from Zero Trust → Networks → Tunnels; its ingress
should route the public hostnames to `http://nginx:80`.

### 2. Check and deploy

```bash
docker compose config
docker compose pull
docker compose up -d
```

### 3. First start

Nginx uses `deploy/nginx/bootstrap.sh`. If no certificate exists yet it creates
a 30-day self-signed certificate with SANs for `quocnhu.online`,
`www.quocnhu.online`, `127.0.0.1` and `LAN_IP`, so HTTPS is available
immediately (browsers warn for the self-signed cert). With the `cloudflare`
profile enabled, certbot can write a Let's Encrypt certificate to
`/etc/letsencrypt/live/$APP_DOMAIN`; nginx copies it and reloads within 30
seconds. Without the profile, nginx serves the self-signed fallback.

Certificate data is stored in the named volume `testenv_certbot_conf`
(`/etc/letsencrypt`). It survives `docker compose down` and container
recreation; only `docker compose down -v` deletes it. Nginx configuration files
are Compose configs (read-only) from `deploy/nginx`, not bind mounts.

Back up the certificates:

```bash
docker run --rm \
  -v testenv_certbot_conf:/data:ro \
  -v "$PWD":/backup \
  alpine tar czf /backup/certbot-conf-backup.tgz -C /data .
```

### 4. Cloudflare Tunnel (optional)

Enable the profile when `DEPLOY_CLOUDFLARE=true`:

```bash
docker compose --profile cloudflare up -d cloudflared certbot
```

The tunnel should send the public hostnames to `http://nginx:80`. Public TLS is
provided by Cloudflare's edge certificate; the nginx certificate is only used
for direct origin or LAN access. Plain HTTP is redirected to HTTPS for the
domain and LAN/IP access. The tunnel origin request carries
`X-Forwarded-Proto: https`, so it is proxied instead of redirected.

Logs:

```bash
docker compose logs -f nginx certbot cloudflared
```

## Jenkins (CI/CD)

The stack includes a LAN-only Jenkins for building/pushing images and
deploying to another host:

- URL: `http://192.168.100.200:8081/` (bound to `JENKINS_BIND_IP`)
- Admin: `JENKINS_ADMIN_ID` / `JENKINS_ADMIN_PASSWORD` from `.env`
- Build and start: `docker compose build jenkins && docker compose up -d jenkins`
- Data: `jenkins_home` volume; the host Docker socket is mounted so Jenkins
  can run `docker build`/`docker push`
- Docker Hub auth: the host `~/.docker/config.json` is mounted read-only at
  `DOCKER_CONFIG_DIR`; `docker push` reuses the existing host login.
- Deploy: the Docker Compose plugin is installed and the project directory is
  mounted at the same absolute path (`TESTENV_WORKDIR`), so the
  `testenv-ci` pipeline can run `cd "$TESTENV_WORKDIR"` and update
  `backend`/`frontend`/`nginx` directly against the physical host's Docker
  daemon.
- Pipeline: `jenkins/pipelines/testenv-ci.yaml` (YAML, Pipeline As YAML
  plugin), created with `./scripts/create-jenkins-job.sh`; trigger with
  `./scripts/trigger-jenkins.sh` or the GitHub webhook.
- Admin/security: `jenkins/casc/jenkins.yaml` (Configuration as Code); no
  Jenkins Groovy init script.
- Plugins and usage: `jenkins/README.md`

Jenkins is not published through the Cloudflare hostname by default. If you
need remote access, add a separate tunnel hostname and protect it with
Cloudflare Access.

## Jenkins pipeline (GitHub push → deploy)

The `testenv-ci` job is generated from `jenkins/pipelines/testenv-ci.yaml`
using the Pipeline As YAML plugin. Full reference: `JENKINS_DEPLOY.md`. On a
push to `main` it:

1. Checks out the single `GITHUB_REPO_URL` repository (backend, frontend and
   deployment files).
2. Builds both images tagged `latest` and `build-<BUILD_NUMBER>` from
   `./backend` and `./frontend`.
3. Pushes both tags to Docker Hub using the mounted host Docker config.
4. Refreshes the host deployment checkout (`$TESTENV_WORKDIR`) from `origin/main`
   when it is clean, so compose/nginx/Jenkins file changes are synced too.
5. Runs `docker compose pull backend frontend` and
   `docker compose up -d --wait --no-deps backend frontend nginx`.
   Jenkins itself is excluded so a deploy cannot restart its own build.
   Cloudflare is optional and disabled by default.
6. Runs the health and `/api/hello` smoke test.

Setup:

```bash
cd "testenv"
docker compose up -d
./scripts/create-jenkins-job.sh   # create/update the testenv-ci job
./scripts/trigger-jenkins.sh      # run once to activate the webhook trigger
```

Add this webhook to the testenv GitHub repository:

- Payload URL: `https://<APP_DOMAIN>/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>`
- Content type: `application/json`
- Event: **Just the push event**
- Jenkins filters to `refs/heads/main`

Or create/update the webhook automatically with a GitHub token:

```env
GITHUB_TOKEN=...
```

```bash
./scripts/create-github-webhook.sh
./scripts/create-github-webhook.sh --dry-run
```

To delete the old split repositories, create the new `testenv` repository,
push the monorepo and install the webhook in one step:

```bash
# GITHUB_TOKEN=... in testenv/.env
./scripts/github-bootstrap.sh
```

`TESTENV_WEBHOOK_TOKEN` is in `.env`. Only the webhook paths
(`/generic-webhook-trigger/`, `/github-webhook/`) are proxied to Jenkins by
nginx; the Jenkins UI stays LAN-only. A Cloudflare WAF rule allows only the
GitHub hook IP ranges from `https://api.github.com/meta` to reach those paths;
manual requests get a Cloudflare 403.

Jenkins credentials can also be added from the CLI:

```bash
./scripts/create-jenkins-credential.sh --id dockerhub \
  --username nquocnhu95it --password-file /path/to/dockerhub-token
./scripts/create-jenkins-credential.sh --id github-token \
  --type secret --secret-file /path/to/github-token
./scripts/create-jenkins-credential.sh --id dockerhub --delete
```

The supplied pipeline reuses the host Docker config, so a Docker Hub
credential is optional.

Verify with `./scripts/smoke-test.sh`, `docker compose ps`, and the Jenkins
**Build History**. The deploy stays on the host and does not restart Jenkins.

## Publishing images

Current images:

- `nquocnhu95it/testbackend26:latest`
- `nquocnhu95it/testfrontend26:latest`

### Local publishing

`docker build` alone never pushes. From the testenv root:

```bash
./publish.sh
```

This builds and pushes `latest` plus a short commit tag for both images.
Run `docker compose pull` afterwards on the server.

## Endpoints

Backend (internal):

- `GET /` → `{ "message": "Hello World from NestJS" }`
- `GET /hello` → `{ "message": "Hello World from NestJS 👋", "timestamp": "..." }`
- `GET /countdown` → `{ "label": "Booking hold expires in", "durationSeconds": 600, "serverTime": "...", "expiresAt": "..." }`
- `GET /weather?lat=10.8231&lon=106.6297` → current Open-Meteo conditions for the coordinates (defaults to Ho Chi Minh City)
- `GET /drive/files` → `{ "files": [{ "name", "size", "contentType", "createdAt", "url", "backendPath" }] }`
- `POST /drive/upload` → multipart field `file` (PNG/JPEG/WebP/GIF, max 10 MB)
- `GET /drive/files/:name` → raw image bytes

Browser-facing (same origin through Next.js):

- `GET /api/hello`
- `GET /api/countdown`
- `GET /api/weather`
- `GET /api/drive/files`
- `POST /api/drive/upload`
- `GET /drive/<name>` → image bytes (nginx static mount in Docker, Next.js proxy in local dev)

The page shows the hello message and raw JSON, runs a 10-request performance
check, ticks a live booking-hold countdown, shows current weather from
Open-Meteo through the NestJS backend, and offers a picture upload gallery that
reads the uploaded files back through nginx. Ports are `4100` (backend) and
`3100` (frontend) so they don't clash with the main project.
