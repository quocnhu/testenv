# Testenv frontend

Next.js 16 UI for the testenv API. No database.

## Environment

Required runtime variable (read with `process.env` on the Next.js server):

```env
API_URL=http://localhost:4100
```

The browser calls same-origin `/api/*`. `app/api/[...path]/route.ts` reads
`process.env.API_URL` at request time and proxies to the NestJS backend.

- No `NEXT_PUBLIC_*` value is baked into the browser bundle.
- Changing `API_URL` requires a restart, not a rebuild.
- Docker example: `API_URL=http://backend:4100`.

Pass the variable through the container environment; do not rely on a
committed `.env` file.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:3100.

## Build

```bash
npm run build
npm run start
```

## Docker

The app uses Next.js standalone output. Image:
`nquocnhu95it/testfrontend26:latest`

```bash
docker build -t nquocnhu95it/testfrontend26:latest .
docker push nquocnhu95it/testfrontend26:latest
```

```bash
docker run --rm -p 3100:3100 \
  -e API_URL=http://backend:4100 \
  nquocnhu95it/testfrontend26:latest
```

Publishing: every push to `main` runs
`.github/workflows/docker-publish.yml` and pushes `latest` plus
`sha-<commit>`. Add `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` as repo
secrets. Locally, run `./publish.sh` from the testenv root.

The page shows the backend hello message, runs a 10-request performance check,
displays a live booking-hold countdown, shows live weather from the backend
(Open-Meteo), and lets you upload a picture to the backend `drive` folder and
browse uploaded pictures.

## Picture upload

- `POST /api/drive/upload` (multipart `file`) is proxied to the backend.
- `GET /api/drive/files` lists uploaded pictures.
- Images render from `/drive/<name>`. In Docker, nginx serves that path from the
  shared `drive_data` volume; local dev uses `app/drive/[name]/route.ts` to
  proxy the image to the backend.

Accepted types: PNG, JPEG, WebP, GIF; maximum 10 MB.
