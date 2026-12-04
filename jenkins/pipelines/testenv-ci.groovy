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
        dir('backend-src') {
          git url: 'https://github.com/quocnhu/testbackend26.git', branch: 'main'
        }
        dir('frontend-src') {
          git url: 'https://github.com/quocnhu/testfrontend26.git', branch: 'main'
        }
      }
    }

    stage('Build images') {
      steps {
        sh '''
          docker build -t "$DOCKERHUB_USER/testbackend26:latest" -t "$DOCKERHUB_USER/testbackend26:$VERSION" ./backend-src
          docker build -t "$DOCKERHUB_USER/testfrontend26:latest" -t "$DOCKERHUB_USER/testfrontend26:$VERSION" ./frontend-src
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
