def repoUrl = env.TESTENV_REPO_URL ?: 'https://github.com/quocnhu/testenv.git'
def webhookToken = env.TESTENV_WEBHOOK_TOKEN ?: 'testenv-gh-9f4c2a7d1e8b3c6f5a0d2e7b4c1f8a6d'

properties([
  pipelineTriggers([
    GenericTrigger(
      genericVariables: [
        [key: 'ref', value: '$.ref'],
        [key: 'repository', value: '$.repository.full_name'],
        [key: 'after', value: '$.after']
      ],
      token: webhookToken,
      causeString: 'Triggered by GitHub push',
      printContributedVariables: true,
      printPostContent: false,
      regexpFilterText: '$ref',
      regexpFilterExpression: 'refs/heads/main'
    )
  ])
])

pipeline {
  agent any

  options {
    timestamps()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    DOCKERHUB_USER = 'nquocnhu95it'
    VERSION = "build-${env.BUILD_NUMBER}"
  }

  stages {
    stage('Checkout') {
      steps {
        deleteDir()
        git url: repoUrl, branch: 'main'
      }
    }

    stage('Build images') {
      steps {
        sh '''
          docker build -t "$DOCKERHUB_USER/testbackend26:latest" -t "$DOCKERHUB_USER/testbackend26:$VERSION" ./backend
          docker build -t "$DOCKERHUB_USER/testfrontend26:latest" -t "$DOCKERHUB_USER/testfrontend26:$VERSION" ./frontend
        '''
      }
    }

    stage('Push to Docker Hub') {
      steps {
        sh '''
          docker push "$DOCKERHUB_USER/testbackend26:latest"
          docker push "$DOCKERHUB_USER/testbackend26:$VERSION"
          docker push "$DOCKERHUB_USER/testfrontend26:latest"
          docker push "$DOCKERHUB_USER/testfrontend26:$VERSION"
        '''
      }
    }

    stage('Sync deploy checkout') {
      steps {
        sh '''
          cd "$TESTENV_WORKDIR"
          if [ ! -d .git ]; then
            echo "WARNING: $TESTENV_WORKDIR is not a git checkout. Skipping compose/config sync."
          elif [ -n "$(git status --porcelain)" ]; then
            echo "WARNING: $TESTENV_WORKDIR has uncommitted changes. Skipping compose/config sync; images still deploy with the current files."
          elif [ "$(git rev-parse --abbrev-ref HEAD)" != "main" ]; then
            echo "WARNING: $TESTENV_WORKDIR is not on the main branch. Skipping compose/config sync."
          else
            git fetch --prune origin main
            if [ "$(git rev-list --count origin/main..HEAD 2>/dev/null || echo 0)" != "0" ]; then
              echo "WARNING: $TESTENV_WORKDIR has commits not pushed to origin/main. Skipping compose/config sync."
            else
              git reset --hard origin/main
            fi
          fi
        '''
      }
    }

    stage('Deploy with Compose') {
      steps {
        sh '''
          cd "$TESTENV_WORKDIR"
          BACKEND_TAG=latest FRONTEND_TAG=latest docker compose pull backend frontend
          BACKEND_TAG=latest FRONTEND_TAG=latest docker compose up -d --wait --wait-timeout 180 --no-deps backend frontend nginx cloudflared certbot
        '''
      }
    }

    stage('Smoke test') {
      steps {
        sh '''
          curl -fsS --retry 15 --retry-delay 2 --retry-connrefused http://nginx/.well-known/health
          curl -fsS --retry 15 --retry-delay 2 --retry-connrefused http://frontend:3100/api/hello
        '''
      }
    }
  }
}
