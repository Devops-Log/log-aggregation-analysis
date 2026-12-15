pipeline {
    agent {
        label 'rootless-docker'
    }

    triggers {
        pollSCM("H/2 * * * *")
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    environment {
        DOCKERHUB_USER = 'city2484'

        // Azure deployment target. AZURE_VM_HOST (the VM public IP from
        // `terraform output vm_public_ip`) is set as a Jenkins global
        // environment variable; when it is unset the Azure stages are skipped.
        AZURE_APP_DIR = '/opt/centrallog'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Verify Docker') {
            steps {
                sh '''
                    docker --version
                    docker compose version
                    docker context show
                    docker info --format '{{json .SecurityOptions}}'
                    docker ps
                '''
            }
        }

        // Static checks and dependency audit, run in throwaway Node containers
        // on the rootless Docker agent. Fails the build (and therefore every
        // deployment) on TypeScript errors, lint errors or CRITICAL advisories.
        stage('Quality & Security Checks') {
            steps {
                sh '''
                    set -e

                    docker run --rm -v "$PWD/backend:/app" -w /app node:20-alpine sh -c '
                        npm ci --no-audit --no-fund &&
                        npx tsc --noEmit &&
                        npm audit --omit=dev --audit-level=critical
                    '

                    docker run --rm -v "$PWD/frontend:/app" -w /app node:20-alpine sh -c '
                        npm ci --include=optional --no-audit --no-fund &&
                        npm run lint &&
                        npx tsc -b &&
                        npm audit --omit=dev --audit-level=critical
                    '
                '''
            }
        }

        stage('Build Backend') {
            steps {
                sh '''
                    docker build \
                      -t ${DOCKERHUB_USER}/centrallog-backend:${BUILD_NUMBER} \
                      ./backend
                '''
            }
        }

        stage('Build Frontend') {
            steps {
                sh '''
                    docker build \
                      --build-arg VITE_API_BASE_URL=/api/v1 \
                      -t ${DOCKERHUB_USER}/centrallog-frontend:${BUILD_NUMBER} \
                      ./frontend
                '''
            }
        }

        stage('Verify Images') {
            steps {
                sh '''
                    docker image inspect \
                      ${DOCKERHUB_USER}/centrallog-backend:${BUILD_NUMBER} \
                      --format '{{.RepoTags}}'

                    docker image inspect \
                      ${DOCKERHUB_USER}/centrallog-frontend:${BUILD_NUMBER} \
                      --format '{{.RepoTags}}'
                '''
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'docker-hub-creds',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x
                        set -e

                        # Use the Rootless Docker socket
                        export DOCKER_HOST="unix://${XDG_RUNTIME_DIR}/docker.sock"

                        # Keep Docker Hub credentials in a temporary directory
                        export DOCKER_CONFIG="$(mktemp -d)"

                        # Remove temporary credentials when the stage exits
                        trap 'docker logout >/dev/null 2>&1 || true; rm -rf "$DOCKER_CONFIG"' EXIT

                        # Log in securely to Docker Hub
                        printf '%s' "$DOCKER_TOKEN" | docker login \
                          --username "$DOCKER_USER" \
                          --password-stdin

                        # Push backend image
                        docker push \
                          ${DOCKERHUB_USER}/centrallog-backend:${BUILD_NUMBER}

                        # Push frontend image
                        docker push \
                          ${DOCKERHUB_USER}/centrallog-frontend:${BUILD_NUMBER}
                    '''
                }
            }
        }

        stage('Deploy Application') {
            steps {
                sh '''
                    set -e

                    echo "Deploying CentralLog Build ${BUILD_NUMBER}"

                    bash -n scripts/deploy.sh

                    bash scripts/deploy.sh "${BUILD_NUMBER}"
                '''
            }
        }

        // Runs only after checks, build, image verification, push and the
        // verified local (university) deployment have all succeeded.
        stage('Deploy to Azure') {
            when {
                expression { return env.AZURE_VM_HOST?.trim() as boolean }
            }
            steps {
                withCredentials([
                    sshUserPrivateKey(
                        credentialsId: 'centrallog-azure-deploy-ssh',
                        keyFileVariable: 'AZURE_SSH_KEY',
                        usernameVariable: 'AZURE_SSH_USER'
                    ),
                    file(
                        credentialsId: 'centrallog-azure-known-hosts',
                        variable: 'AZURE_KNOWN_HOSTS'
                    ),
                    file(
                        credentialsId: 'centrallog-azure-mongo-env',
                        variable: 'AZURE_MONGO_ENV'
                    ),
                    file(
                        credentialsId: 'centrallog-azure-backend-env',
                        variable: 'AZURE_BACKEND_ENV'
                    ),
                    usernamePassword(
                        credentialsId: 'docker-hub-creds',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x
                        set -eu

                        TARGET="${AZURE_SSH_USER}@${AZURE_VM_HOST}"

                        # Strict host key checking against a pinned known_hosts
                        # credential; key-only, non-interactive SSH.
                        rssh() {
                            ssh -i "$AZURE_SSH_KEY" \
                                -o IdentitiesOnly=yes \
                                -o BatchMode=yes \
                                -o StrictHostKeyChecking=yes \
                                -o UserKnownHostsFile="$AZURE_KNOWN_HOSTS" \
                                -o ConnectTimeout=15 \
                                "$TARGET" "$@"
                        }

                        rscp() {
                            scp -i "$AZURE_SSH_KEY" \
                                -o IdentitiesOnly=yes \
                                -o BatchMode=yes \
                                -o StrictHostKeyChecking=yes \
                                -o UserKnownHostsFile="$AZURE_KNOWN_HOSTS" \
                                -o ConnectTimeout=15 \
                                "$@"
                        }

                        echo "Deploying CentralLog Build ${BUILD_NUMBER} to Azure VM ${AZURE_VM_HOST}"

                        bash -n scripts/deploy-azure.sh
                        bash -n scripts/mongo-backup.sh

                        rssh "test -d ${AZURE_APP_DIR} && test -w ${AZURE_APP_DIR} && mkdir -p ${AZURE_APP_DIR}/backend && docker compose version"

                        # Deployment assets (no secrets)
                        rscp docker-compose.azure.yml scripts/deploy-azure.sh scripts/mongo-backup.sh \
                            "${TARGET}:${AZURE_APP_DIR}/"
                        rssh "chmod 750 ${AZURE_APP_DIR}/deploy-azure.sh ${AZURE_APP_DIR}/mongo-backup.sh"

                        # Runtime configuration from Jenkins secret-file credentials,
                        # streamed over SSH and written with 0600 permissions.
                        rssh "umask 077 && cat > ${AZURE_APP_DIR}/mongo.env.new && mv ${AZURE_APP_DIR}/mongo.env.new ${AZURE_APP_DIR}/mongo.env" \
                            < "$AZURE_MONGO_ENV"
                        rssh "umask 077 && cat > ${AZURE_APP_DIR}/backend/.env.local.new && mv ${AZURE_APP_DIR}/backend/.env.local.new ${AZURE_APP_DIR}/backend/.env.local" \
                            < "$AZURE_BACKEND_ENV"

                        # Pull + deploy + health check + automatic rollback on the VM.
                        # Docker Hub credentials are only sent (via stdin) when the
                        # repositories are private: set AZURE_DOCKERHUB_LOGIN=true.
                        if [ "${AZURE_DOCKERHUB_LOGIN:-false}" = "true" ]; then
                            printf '%s\\n%s\\n' "$DOCKER_USER" "$DOCKER_TOKEN" | rssh \
                                "APP_DIR=${AZURE_APP_DIR} DOCKERHUB_USER=${DOCKERHUB_USER} DOCKERHUB_LOGIN=1 bash ${AZURE_APP_DIR}/deploy-azure.sh ${BUILD_NUMBER}"
                        else
                            rssh "APP_DIR=${AZURE_APP_DIR} DOCKERHUB_USER=${DOCKERHUB_USER} bash ${AZURE_APP_DIR}/deploy-azure.sh ${BUILD_NUMBER}" \
                                < /dev/null
                        fi
                    '''
                }
            }
        }

        stage('Verify Azure Deployment') {
            when {
                expression { return env.AZURE_VM_HOST?.trim() as boolean }
            }
            steps {
                sh '''
                    set -eu

                    # External check through the public IP and NSG (port 80 only).
                    for attempt in $(seq 1 10); do
                        FRONTEND_STATUS=$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' \
                            "http://${AZURE_VM_HOST}/" || true)
                        API_STATUS=$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' \
                            "http://${AZURE_VM_HOST}/api/v1/logs/metrics" || true)

                        if [ "$FRONTEND_STATUS" = "200" ] && [ "$API_STATUS" = "200" ]; then
                            echo "Azure frontend: PASSED (http://${AZURE_VM_HOST}/)"
                            echo "Azure API via Nginx: PASSED"
                            exit 0
                        fi

                        echo "External check ${attempt}/10 (frontend=${FRONTEND_STATUS}, api=${API_STATUS})"
                        sleep 5
                    done

                    echo "Azure deployment is not reachable from Jenkins on port 80"
                    exit 1
                '''
            }
        }
    }

    post {
        success {
            echo 'CentralLog images built, pushed and deployed successfully!'
        }

        failure {
            echo 'CentralLog pipeline failed. Check console output.'
        }

        always {
            echo "Pipeline execution finished: Build #${BUILD_NUMBER}"
        }
    }
}
