pipeline {
    agent {
        label 'rootless-docker'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    environment {
        BACKEND_IMAGE = 'centrallog-backend:ci'
        FRONTEND_IMAGE = 'centrallog-frontend:ci'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Backend Tests & Build') {
            steps {
                sh '''
                    docker run --rm --network none \
                      -v "$WORKSPACE/backend:/app" \
                      -w /app \
                      node:24-alpine \
                      sh -c "npm ci && npm test && npm run build"
                '''
            }
        }

        stage('Frontend Tests') {
            steps {
                sh '''
                    docker run --rm --network none \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      node:24-alpine \
                      sh -c "npm ci && npm test"
                '''
            }
        }

        stage('Frontend Lint') {
            steps {
                sh '''
                    docker run --rm --network none \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      node:24-alpine \
                      sh -c "npm run lint"
                '''
            }
        }

        stage('Frontend Build') {
            steps {
                sh '''
                    docker run --rm --network none \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      node:24-alpine \
                      sh -c "npm run build"
                '''
            }
        }

        stage('Build Backend Docker Image') {
            steps {
                sh '''
                    docker build \
                      -t "$BACKEND_IMAGE" \
                      ./backend
                '''
            }
        }

        stage('Build Frontend Docker Image') {
            steps {
                sh '''
                    docker build \
                      --build-arg VITE_API_BASE_URL=/api/v1 \
                      -t "$FRONTEND_IMAGE" \
                      ./frontend
                '''
            }
        }
    }

    post {
        success {
            echo 'CI Pipeline completed successfully!'
        }

        failure {
            echo 'CI Pipeline failed. Check the stage logs.'
        }

        always {
            echo 'CentralLog CI Pipeline execution finished.'
        }
    }
}
