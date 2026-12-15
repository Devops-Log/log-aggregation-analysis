#!/usr/bin/env bash
#
# CentralLog Azure VM deployment script.
#
# Runs ON the Azure VM (as the non-sudo "deploy" user, a docker group member).
# Jenkins copies this script, docker-compose.azure.yml and mongo-backup.sh to
# APP_DIR over SSH, writes the env files from Jenkins Credentials, then runs:
#
#     bash /opt/centrallog/deploy-azure.sh <build-number>
#
# Behaviour:
#   1. Verifies config files and Compose configuration.
#   2. Pulls the explicitly tagged images from Docker Hub (optional
#      registry login with a token read from stdin, never stored on disk).
#   3. Takes a pre-deployment MongoDB backup (non-fatal).
#   4. First deployment: starts the full stack.
#      Later deployments: verifies the running version is healthy, replaces
#      only backend + frontend (MongoDB and its volume are left untouched),
#      and rolls back to the previous image tags if health checks fail.
#   5. Records the deployed tags in .env (read by Docker Compose).

set -euo pipefail

BUILD_VERSION="${1:?Build number is required}"

APP_DIR="${APP_DIR:-/opt/centrallog}"
DOCKERHUB_USER="${DOCKERHUB_USER:-city2484}"
COMPOSE_FILE="docker-compose.azure.yml"
APP_URL="${APP_URL:-http://127.0.0.1}"
KEEP_IMAGE_TAGS="${KEEP_IMAGE_TAGS:-3}"

NEW_BACKEND="${DOCKERHUB_USER}/centrallog-backend:${BUILD_VERSION}"
NEW_FRONTEND="${DOCKERHUB_USER}/centrallog-frontend:${BUILD_VERSION}"

cd "$APP_DIR"

compose() {
    docker compose -f "$COMPOSE_FILE" "$@"
}

echo "===== CENTRALLOG AZURE DEPLOYMENT: BUILD ${BUILD_VERSION} ====="

# ---------------------------------------------------------------- preflight
for f in "$COMPOSE_FILE" mongo.env backend/.env.local; do
    if [ ! -r "$f" ]; then
        echo "ERROR: required file ${APP_DIR}/${f} is missing or unreadable"
        exit 1
    fi
done

BACKEND_IMAGE="$NEW_BACKEND" FRONTEND_IMAGE="$NEW_FRONTEND" \
    compose config --quiet

# ------------------------------------------------------------- image pull
TMP_DOCKER_CONFIG=""
cleanup_tmp() {
    if [ -n "$TMP_DOCKER_CONFIG" ]; then
        rm -rf "$TMP_DOCKER_CONFIG"
    fi
}
trap cleanup_tmp EXIT

pull_images() {
    if [ "${DOCKERHUB_LOGIN:-0}" = "1" ]; then
        # Private repositories: credentials arrive on stdin as two lines
        # (username, access token) and live only in a temporary config dir
        # that is removed right after the pull (and on any exit).
        local user token
        IFS= read -r user
        IFS= read -r token
        TMP_DOCKER_CONFIG="$(mktemp -d)"
        printf '%s' "$token" | DOCKER_CONFIG="$TMP_DOCKER_CONFIG" \
            docker login --username "$user" --password-stdin >/dev/null
        unset token
    fi

    DOCKER_CONFIG="${TMP_DOCKER_CONFIG:-${DOCKER_CONFIG:-$HOME/.docker}}" \
        docker pull --quiet "$NEW_BACKEND"
    DOCKER_CONFIG="${TMP_DOCKER_CONFIG:-${DOCKER_CONFIG:-$HOME/.docker}}" \
        docker pull --quiet "$NEW_FRONTEND"
    docker pull --quiet mongo:7 >/dev/null || true

    cleanup_tmp
    TMP_DOCKER_CONFIG=""
}

echo "Pulling ${NEW_BACKEND} and ${NEW_FRONTEND}"
pull_images

# ------------------------------------------------------------ health check
check_health() {
    local attempts="${1:-20}" frontend api
    for attempt in $(seq 1 "$attempts"); do
        frontend=$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' "${APP_URL}/" || true)
        api=$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' "${APP_URL}/api/v1/logs/metrics" || true)

        if [ "$frontend" = "200" ] && [ "$api" = "200" ]; then
            echo "Frontend health check (${APP_URL}/): PASSED"
            echo "Backend API via Nginx (${APP_URL}/api/v1/logs/metrics): PASSED"
            return 0
        fi

        echo "Health check attempt ${attempt}/${attempts} (frontend=${frontend}, api=${api})"
        sleep 3
    done
    return 1
}

save_version() {
    (
        umask 077
        printf 'BACKEND_IMAGE=%s\nFRONTEND_IMAGE=%s\n' "$1" "$2" > .env.new
        mv .env.new .env
    )
}

# -------------------------------------------------------- pre-deploy backup
if [ -x ./mongo-backup.sh ] && docker inspect centrallog-mongodb >/dev/null 2>&1; then
    echo "Taking pre-deployment MongoDB backup"
    ./mongo-backup.sh || echo "WARNING: pre-deployment backup failed; continuing"
fi

# ------------------------------------------------------------ first deploy
OLD_BACKEND=$(docker inspect centrallog-backend --format '{{.Config.Image}}' 2>/dev/null || true)
OLD_FRONTEND=$(docker inspect centrallog-frontend --format '{{.Config.Image}}' 2>/dev/null || true)

# .env is only written after a verified deployment. Without it there is no
# known-good version to roll back to, so (re)run the full first deployment.
if [ ! -f .env ] || [ -z "$OLD_BACKEND" ] || [ -z "$OLD_FRONTEND" ]; then
    echo "===== FIRST DEPLOYMENT (no verified previous version) ====="
    BACKEND_IMAGE="$NEW_BACKEND" FRONTEND_IMAGE="$NEW_FRONTEND" \
        compose up -d --no-build --pull never

    if ! check_health 40; then
        echo "ERROR: first deployment failed health verification"
        compose ps
        compose logs --tail 50 backend frontend
        exit 1
    fi

    save_version "$NEW_BACKEND" "$NEW_FRONTEND"
    compose ps
    echo "===== DEPLOYMENT SUCCESSFUL: BUILD ${BUILD_VERSION} ====="
    exit 0
fi

echo "Previous backend:  ${OLD_BACKEND}"
echo "Previous frontend: ${OLD_FRONTEND}"
echo "New backend:       ${NEW_BACKEND}"
echo "New frontend:      ${NEW_FRONTEND}"

# Rollback requires the previous images to still be present locally.
docker image inspect "$OLD_BACKEND" >/dev/null
docker image inspect "$OLD_FRONTEND" >/dev/null

rollback() {
    echo "===== ROLLING BACK TO ${OLD_BACKEND} / ${OLD_FRONTEND} ====="
    if BACKEND_IMAGE="$OLD_BACKEND" FRONTEND_IMAGE="$OLD_FRONTEND" \
        compose up -d --no-build --pull never --no-deps --force-recreate backend frontend \
        && check_health; then
        save_version "$OLD_BACKEND" "$OLD_FRONTEND"
        echo "Rollback completed successfully"
    else
        echo "ERROR: Rollback failed. Manual intervention required."
    fi
}

# Same safety gate as scripts/deploy.sh: do not replace an unhealthy system
# (there would be no known-good version to roll back to).
if ! check_health; then
    echo "Current application is unhealthy. Deployment cancelled."
    exit 1
fi

# Make sure MongoDB is running; never recreate it (volume is preserved).
BACKEND_IMAGE="$OLD_BACKEND" FRONTEND_IMAGE="$OLD_FRONTEND" \
    compose up -d --no-build --pull never --no-recreate mongodb

echo "===== DEPLOYING BUILD ${BUILD_VERSION} ====="
if ! BACKEND_IMAGE="$NEW_BACKEND" FRONTEND_IMAGE="$NEW_FRONTEND" \
    compose up -d --no-build --pull never --no-deps --force-recreate backend frontend; then
    rollback
    exit 1
fi

echo "===== VERIFYING NEW DEPLOYMENT ====="
if ! check_health; then
    echo "New deployment failed health verification"
    compose logs --tail 50 backend frontend || true
    rollback
    exit 1
fi

if ! save_version "$NEW_BACKEND" "$NEW_FRONTEND"; then
    echo "Failed to save deployment version"
    rollback
    exit 1
fi

# --------------------------------------------------------- image cleanup
# Keep the newest KEEP_IMAGE_TAGS numeric tags per repository (always
# including the running and previous versions) to bound disk usage.
cleanup_images() {
    local repo tag
    for repo in "${DOCKERHUB_USER}/centrallog-backend" "${DOCKERHUB_USER}/centrallog-frontend"; do
        docker image ls "$repo" --format '{{.Tag}}' \
            | grep -E '^[0-9]+$' | sort -rn | tail -n +"$((KEEP_IMAGE_TAGS + 1))" \
            | while read -r tag; do
                case "${repo}:${tag}" in
                    "$NEW_BACKEND"|"$NEW_FRONTEND"|"$OLD_BACKEND"|"$OLD_FRONTEND") continue ;;
                esac
                docker image rm "${repo}:${tag}" >/dev/null 2>&1 || true
            done
    done
}
cleanup_images || true

echo "===== DEPLOYMENT SUCCESSFUL: BUILD ${BUILD_VERSION} ====="
compose ps
