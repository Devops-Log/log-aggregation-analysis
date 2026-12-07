pipeline {
    agent {
        label 'rootless-docker'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timeout(time: 30, unit: 'MINUTES')
    }

    environment {
        NODE_IMAGE = 'node:24-alpine'
        BACKEND_IMAGE = 'centrallog-backend'
        FRONTEND_IMAGE = 'centrallog-frontend'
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
                    docker info
                '''
            }
        }

        stage('Install Backend Dependencies') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/backend:/app" \
                      -w /app \
                      "$NODE_IMAGE" npm ci
                '''
            }
        }

        stage('Backend Tests') {
            steps {
                sh '''
                    docker run --rm \
                      --network none \
                      -e NODE_ENV=test \
                      -e MONGO_URI=mongodb://127.0.0.1:27017/centrallog_test \
                      -e JWT_SECRET=ci-test-only-secret-not-for-production \
                      -v "$WORKSPACE/backend:/app" \
                      -w /app \
                      "$NODE_IMAGE" npm test
                '''
            }
        }

        stage('Backend Build') {
            steps {
                sh '''
                    docker run --rm \
                      --network none \
                      -v "$WORKSPACE/backend:/app" \
                      -w /app \
                      "$NODE_IMAGE" npm run build
                '''
            }
        }

        stage('Install Frontend Dependencies') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      "$NODE_IMAGE" npm ci --include=optional
                '''
            }
        }

        stage('Frontend Tests') {
            steps {
                sh '''
                    docker run --rm \
                      --network none \
                      -e CI=true \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      "$NODE_IMAGE" npm test
                '''
            }
        }

        stage('Frontend Lint') {
            steps {
                sh '''
                    docker run --rm \
                      --network none \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      "$NODE_IMAGE" npm run lint
                '''
            }
        }

        stage('Frontend Build') {
            steps {
                sh '''
                    docker run --rm \
                      --network none \
                      -e VITE_API_BASE_URL=/api/v1 \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      "$NODE_IMAGE" npm run build
                '''
            }
        }

        stage('Build Backend Docker Image') {
            steps {
                sh '''
                    docker build \
                      -t "$BACKEND_IMAGE:ci-$BUILD_NUMBER" \
                      ./backend
                '''
            }
        }

        stage('Build Frontend Docker Image') {
            steps {
                sh '''
                    docker build \
                      --build-arg VITE_API_BASE_URL=/api/v1 \
                      -t "$FRONTEND_IMAGE:ci-$BUILD_NUMBER" \
                      ./frontend
                '''
            }
        }

        stage('Verify Docker Images') {
            steps {
                sh '''
                    docker image inspect "$BACKEND_IMAGE:ci-$BUILD_NUMBER"
                    docker image inspect "$FRONTEND_IMAGE:ci-$BUILD_NUMBER"
                '''
            }
        }
    }

    post {
        success {
            echo 'CentralLog MERN CI completed successfully!'
        }

        failure {
            echo 'CentralLog MERN CI failed. Check the stage logs.'
        }

        always {
            echo 'CentralLog MERN CI execution finished.'
        }
    }
}
