SHELL := /bin/bash

.PHONY: up down build jenkins-job trigger github-webhook smoke logs

up:
	docker compose up -d

down:
	docker compose down

build:
	docker compose build jenkins

jenkins-job:
	./scripts/create-jenkins-job.sh

trigger:
	set -a; . ./.env; set +a; \
	docker compose exec -T \
		-e JENKINS_ADMIN_ID="$${JENKINS_ADMIN_ID:-admin}" \
		-e JENKINS_ADMIN_PASSWORD="$${JENKINS_ADMIN_PASSWORD}" \
		jenkins sh -c '\
			set -eu; \
			[ -f /tmp/jenkins-cli.jar ] || curl -fsS http://127.0.0.1:8080/jnlpJars/jenkins-cli.jar -o /tmp/jenkins-cli.jar; \
			[ -f /tmp/jenkins-cli-auth ] || printf "%s\n" "$$JENKINS_ADMIN_ID:$$JENKINS_ADMIN_PASSWORD" > /tmp/jenkins-cli-auth; \
			chmod 600 /tmp/jenkins-cli-auth; \
			java -jar /tmp/jenkins-cli.jar -s http://127.0.0.1:8080/ -auth @/tmp/jenkins-cli-auth -http build testenv-ci'

github-webhook:
	./scripts/create-github-webhook.sh

smoke:
	./scripts/smoke-test.sh

logs:
	docker compose logs -f --tail=100
