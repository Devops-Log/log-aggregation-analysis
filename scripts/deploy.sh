#!/usr/bin/env bash

set -euo pipefail

DEPLOY_DIR="/home/user/log-aggregation-analysis"
DOCKERHUB_USER="city2484"

BUILD_VERSION="${1:?Build number is required}"

NEW_BACKEND="${DOCKERHUB_USER}/centrallog-backend:${BUILD_VERSION}"
NEW_FRONTEND="${DOCKERHUB_USER}/centrallog-frontend:${BUILD_VERSION}"

cd "$DEPLOY_DIR"

echo "===== STARTING DEPLOYMENT ====="

# Verify required configuration files
test -r mongo.env
test -r backend/.env.local
test -r .env

docker compose config --quiet

# Record currently deployed images
OLD_BACKEND=$(docker inspect centrallog-backend \
    --format '{{.Config.Image}}')

OLD_FRONTEND=$(docker inspect centrallog-frontend \
    --format '{{.Config.Image}}')

echo "Previous backend: $OLD_BACKEND"
echo "Previous frontend: $OLD_FRONTEND"

echo "New backend: $NEW_BACKEND"
echo "New frontend: $NEW_FRONTEND"

# Verify new and previous images exist locally
docker image inspect "$NEW_BACKEND" >/dev/null
docker image inspect "$NEW_FRONTEND" >/dev/null
docker image inspect "$OLD_BACKEND" >/dev/null
docker image inspect "$OLD_FRONTEND" >/dev/null

# Application health verification
check_health() {
    for attempt in $(seq 1 20); do

        FRONTEND_STATUS=$(curl -s --max-time 5 \
            -o /dev/null -w '%{http_code}' \
            http://localhost:5173/ || true)

        API_STATUS=$(curl -s --max-time 5 \
            -o /dev/null -w '%{http_code}' \
            http://localhost:5173/api/v1/logs/metrics || true)

        if [ "$FRONTEND_STATUS" = "200" ] && \
           [ "$API_STATUS" = "200" ]; then

            echo "Frontend health check: PASSED"
            echo "Backend API health check: PASSED"

            return 0
        fi

        echo "Health check attempt $attempt/20"
        sleep 3
    done

    return 1
}

# Restore previous images if deployment fails
rollback() {
    echo "===== ROLLING BACK DEPLOYMENT ====="

    if BACKEND_IMAGE="$OLD_BACKEND" \
       FRONTEND_IMAGE="$OLD_FRONTEND" \
       docker compose up -d \
           --no-build \
           --pull never \
           --no-deps \
           --force-recreate \
           backend frontend && check_health; then

        echo "Rollback completed successfully"
    else
        echo "ERROR: Rollback failed. Manual intervention required."
    fi
}

# Verify current application before replacing it
if ! check_health; then
    echo "Current application is unhealthy. Deployment cancelled."
    exit 1
fi

# Deploy new application images
echo "===== DEPLOYING BUILD $BUILD_VERSION ====="

if ! BACKEND_IMAGE="$NEW_BACKEND" \
     FRONTEND_IMAGE="$NEW_FRONTEND" \
     docker compose up -d \
         --no-build \
         --pull never \
         --no-deps \
         --force-recreate \
         backend frontend; then

    rollback
    exit 1
fi

# Verify the new application
echo "===== VERIFYING NEW DEPLOYMENT ====="

if ! check_health; then
    echo "New deployment failed health verification"
    rollback
    exit 1
fi

# Persist successful deployment version
if ! (
    umask 077

    printf 'BACKEND_IMAGE=%s\nFRONTEND_IMAGE=%s\n' \
        "$NEW_BACKEND" "$NEW_FRONTEND" > .env.new

    mv .env.new .env
); then
    echo "Failed to save deployment version"
    rollback
    exit 1
fi

echo "===== DEPLOYMENT SUCCESSFUL ====="

docker compose ps

echo "Successfully deployed Build $BUILD_VERSION"
