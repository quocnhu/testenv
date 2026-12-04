# Jenkins

Jenkins is part of the testenv Compose stack and is intended for CI/CD:
build the backend/frontend images, push them to Docker Hub, and deploy the
stack to another host over SSH.

## Access

- URL: `http://192.168.100.200:8081/` (LAN only by default)
- Admin user: `JENKINS_ADMIN_ID` from `testenv/.env` (default `admin`)
- Password: `JENKINS_ADMIN_PASSWORD` from `testenv/.env`
- The root URL is set from `JENKINS_BASE_URL`.

The container publishes `8081` only on `JENKINS_BIND_IP` (default
`192.168.100.200`). Jenkins is deliberately not exposed on the public
Cloudflare hostname.

## What is installed

- Jenkins LTS with the plugins in `plugins.txt`:
  Git, Pipeline, Docker Pipeline, Credentials Binding, SSH Agent, GitHub,
  Stage View, Timestamper, Workspace Cleanup, Build Timeout,
  Generic Webhook Trigger.
- Docker CLI 28.5.2 and Docker Compose v2.40.3, Git, OpenSSH client, curl.
- The host Docker socket is mounted at `/var/run/docker.sock`, so Jenkins
  can build/run containers with the host daemon. Verified with `docker ps`
  inside the container.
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

The first start creates the admin account from `JENKINS_ADMIN_ID` /
`JENKINS_ADMIN_PASSWORD` through `init.groovy.d/01-admin.groovy`. The
`jenkins_home` volume keeps jobs, credentials and build history. Changing the
password in `.env` later does not reset an existing account; use
**Manage Jenkins → Users** or remove the volume for a fresh install.

## Deploy the local stack from Jenkins

The host Docker socket is mounted, so `docker` commands in Jenkins act on the
**physical host**: containers, networks, ports and volumes are created on this
machine. The project directory is also mounted at the same absolute path
(`TESTENV_WORKDIR`), and the Docker Compose plugin is installed, so a pipeline
can update the running stack directly:

```groovy
stage('Deploy local stack') {
  steps {
    sh '''
      cd "$TESTENV_WORKDIR"
      BACKEND_TAG=$IMAGE_TAG FRONTEND_TAG=$IMAGE_TAG docker compose pull backend frontend
      BACKEND_TAG=$IMAGE_TAG FRONTEND_TAG=$IMAGE_TAG docker compose \
        up -d --wait --wait-timeout 180 --no-deps backend frontend nginx cloudflared certbot
    '''
  }
}
```

Do not include `jenkins` in that deploy command. Recreating the Jenkins
container during a build would kill the running pipeline. Let
`cloudflared` and `certbot` stay as they are unless you explicitly need to
update them.

A complete example is in `Jenkinsfile.local-deploy.example`. For deploying to
a **different** machine, use the SSH-based example in `Jenkinsfile.example`
instead.

## GitHub push pipeline (`testenv-ci`)

The reproducible job definition is `pipelines/testenv-ci.groovy`. It is
created/updated by:

```bash
cd "testenv"
make jenkins-job
make trigger      # first run activates the Generic Webhook Trigger
```

Flow on a push to `main`:

1. Checkout both repositories.
2. Build backend and frontend images tagged `latest` and `build-<BUILD_NUMBER>`.
3. Push both tags to Docker Hub.
4. `docker compose pull` and
   `up -d --wait --no-deps backend frontend nginx cloudflared certbot`.
5. Health and `/api/hello` smoke test.

GitHub webhook (add to **both** repositories):

- Payload URL: `https://<APP_DOMAIN>/generic-webhook-trigger/invoke?token=<TESTENV_WEBHOOK_TOKEN>`
- Content type: `application/json`
- Event: **Just the push event**
- Jenkins only accepts `refs/heads/main`

`TESTENV_WEBHOOK_TOKEN` is stored in `testenv/.env`. nginx only proxies the
webhook paths (`/generic-webhook-trigger/`, `/github-webhook/`); the Jenkins UI
stays LAN-only. The deploy uses `--no-deps` and nginx resolves the Jenkins
upstream at request time, so a deployment never recreates Jenkins.

## Automate Jenkins configuration

The Jenkins CLI (`/tmp/jenkins-cli.jar` inside the container) configures the
Jenkins side:

- `scripts/create-jenkins-job.sh` — creates/updates the `testenv-ci` job with
  its inline pipeline and Generic Webhook Trigger.
- `scripts/create-jenkins-credential.sh` — creates/updates `username-password`
  or `secret text` credentials through the CLI `groovy` command. Secrets are
  read from files, not process arguments.

```bash
./scripts/create-jenkins-credential.sh --id dockerhub \
  --username nquocnhu95it --password-file /path/to/dockerhub-token

./scripts/create-jenkins-credential.sh --id github-token \
  --type secret --secret-file /path/to/github-token

./scripts/create-jenkins-credential.sh --id dockerhub --delete
```

The GitHub **repository** webhook is not a Jenkins setting, so the Jenkins CLI
alone cannot create it. `scripts/create-github-webhook.sh` uses the GitHub API
with `GITHUB_TOKEN` to create/update the hook on both repos:

```env
GITHUB_TOKEN=...
```

```bash
make github-webhook
./scripts/create-github-webhook.sh --dry-run
```

The token needs classic `admin:repo_hook` (or `repo`) scope, or fine-grained
**Webhooks: read/write** access.

## Suggested credentials

Add these in **Manage Jenkins → Credentials → System → Global credentials**:

- Docker Hub: **optional**. The `testenv-ci` job reuses the host Docker config
  mounted via `DOCKER_CONFIG_DIR`. Add a `dockerhub` credential only if you
  remove that mount or use the SSH example.
- GitHub: a personal access token only if the repos are private.
- Target server: an SSH username/private key for remote deployments.

## Example pipeline

A copyable version is in `Jenkinsfile.example`:

```groovy
pipeline {
  agent any

  environment {
    DOCKERHUB_USER = 'nquocnhu95it'
    IMAGE_TAG = "${env.BUILD_NUMBER}"
  }

  stages {
    stage('Checkout') {
      steps {
        dir('backend-src') {
          git url: 'https://github.com/quocnhu/testbackend26.git', branch: 'main'
        }
        dir('frontend-src') {
          git url: 'https://github.com/quocnhu/testfrontend26.git', branch: 'main'
        }
      }
    }

    stage('Build and push backend') {
      steps {
        sh 'docker build -t $DOCKERHUB_USER/testbackend26:$IMAGE_TAG ./backend-src'
        withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DOCKER_USER', passwordVariable: 'DOCKER_PASS')]) {
          sh 'echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin'
          sh 'docker push $DOCKERHUB_USER/testbackend26:$IMAGE_TAG'
        }
      }
    }

    stage('Build and push frontend') {
      steps {
        sh 'docker build -t $DOCKERHUB_USER/testfrontend26:$IMAGE_TAG ./frontend-src'
        withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DOCKER_USER', passwordVariable: 'DOCKER_PASS')]) {
          sh 'echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin'
          sh 'docker push $DOCKERHUB_USER/testfrontend26:$IMAGE_TAG'
        }
      }
    }

    stage('Deploy') {
      steps {
        sshagent(['deploy-key']) {
          sh '''
            ssh -o StrictHostKeyChecking=no deploy@target-host \
              "cd /path/to/testenv && BACKEND_TAG=$IMAGE_TAG docker compose pull backend && docker compose up -d backend"
          '''
        }
      }
    }
  }
}
```

Adjust repository URLs, credential IDs, target host and paths to match the
destination.

## Exposing Jenkins to the internet

Do not expose port `8081` directly. If remote access is needed:

1. Add a Cloudflare Tunnel public hostname (for example
   `jenkins.quocnhu.online`) pointing to `http://jenkins:8080`.
2. Put the hostname behind **Cloudflare Access** (Zero Trust) with an email
   or SSO policy.
3. Keep Jenkins authentication enabled and use strong credentials.

The Jenkins container has access to the host Docker socket, so treating it as
an admin-only service is important.
