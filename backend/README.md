# Testenv backend

NestJS 11 API for the testenv demo. No database.

## Environment

Required runtime variables (read with `process.env`):

```env
PORT=4100
CORS_ORIGINS=http://localhost:3100,http://127.0.0.1:3100
```

- `PORT` must be a positive integer.
- `CORS_ORIGINS` is a comma-separated allow-list of browser origins. It only
  matters for direct browser → API calls; requests through the frontend's
  `/api` proxy are same-origin and do not use CORS.

Optional:

- `DRIVE_DIR` — folder for uploaded pictures. Defaults to `./drive`; the Docker
  image uses `/app/drive` (backed by the `drive_data` volume).

`backend/.env` is loaded in development. In Docker, pass the variables through
the container environment (Compose `environment:` or `--env-file`).

## Run

```bash
npm install
npm run start:dev
```

API: http://localhost:4100

## Build

```bash
npm run build
npm run start:prod
```

## Docker

Image: `nquocnhu95it/testbackend26:latest`

```bash
docker build -t nquocnhu95it/testbackend26:latest .
docker push nquocnhu95it/testbackend26:latest
```

The image requires runtime env:

```bash
docker run --rm -p 4100:4100 \
  -e PORT=4100 \
  -e CORS_ORIGINS=https://quocnhu.online \
  nquocnhu95it/testbackend26:latest
```

Uploaded pictures are stored in `/app/drive` (image default). Mount a volume
there to keep them across container recreation:

```bash
-e DRIVE_DIR=/app/drive -v testenv_drive_data:/app/drive
```

Publishing: every push to `main` runs
`.github/workflows/docker-publish.yml` and pushes `latest` plus
`sha-<commit>`. Add `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` as repo
secrets. Locally, run `./publish.sh` from the testenv root.

## Endpoints

- `GET /`
- `GET /hello`
- `GET /countdown`
- `GET /weather?city=hcm` — current Open-Meteo conditions for Ho Chi Minh City (or raw `lat`/`lon`)
- `GET /drive/files` — list uploaded pictures
- `POST /drive/upload` — multipart `file` (PNG/JPEG/WebP/GIF, max 10 MB)
- `GET /drive/files/:name` — raw picture bytes
