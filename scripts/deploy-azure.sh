#!/usr/bin/env bash
#
# CentralLog Azure VM deployment script.
#
# Runs ON the Azure VM (as the non-sudo "deploy" user, a docker group member).
# Run with backend and frontend repository@sha256 references. Upgrades require
# a successful database backup and retain previous images for rollback.

set -euo pipefail

NEW_BACKEND="${1:?Backend repository@sha256 reference is required}"
NEW_FRONTEND="${2:?Frontend repository@sha256 reference is required}"

APP_DIR="${APP_DIR:-/opt/centrallog}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.azure.yml}"
APP_URL="${APP_URL:-http://127.0.0.1}"
MONGO_CONTAINER="${MONGO_CONTAINER:-centrallog-mongodb}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-centrallog-backend}"
FRONTEND_CONTAINER="${FRONTEND_CONTAINER:-centrallog-frontend}"
BACKEND_REPO="${BACKEND_REPO:-city2484/centrallog-backend}"
FRONTEND_REPO="${FRONTEND_REPO:-city2484/centrallog-frontend}"
DEPLOY_PROJECT="${DEPLOY_PROJECT:-centrallog}"

valid_image() {
    local digest="${1##*@sha256:}"
    [[ "$digest" =~ ^[a-f0-9]{64}$ && "$1" == "$2@sha256:$digest" ]]
}
valid_image "$NEW_BACKEND" "$BACKEND_REPO" || { echo 'Invalid backend repository@sha256 reference' >&2; exit 2; }
valid_image "$NEW_FRONTEND" "$FRONTEND_REPO" || { echo 'Invalid frontend repository@sha256 reference' >&2; exit 2; }

cd "$APP_DIR"
# Host-owned overlays survive application releases and rollback independently.
OVERLAYS=()
if [ -e https.enabled ]; then
    [ -r docker-compose.https-app.yml ] || { echo 'HTTPS overlay missing'; exit 2; }
    OVERLAYS+=(-f "$APP_DIR/docker-compose.https-app.yml")
    APP_URL=https://centrallog.indiasouthcentral.cloudapp.azure.com
    export APP_URL
fi
if [ -e monitoring.enabled ]; then
    [ -r docker-compose.monitoring-app.yml ] || { echo 'Monitoring overlay missing'; exit 2; }
    OVERLAYS+=(-f "$APP_DIR/docker-compose.monitoring-app.yml")
fi
umask 077
exec 9>"$APP_DIR/.deploy.lock"
flock -n 9 || { echo 'Another deployment is in progress'; exit 2; }

BACKUP_SCRIPT=./mongo-backup.sh
if [ -n "${RELEASE_DIR:-}" ]; then
    # Jenkins uploads into a private directory. Compare both files before
    # installing either, and never replace existing configuration.
    for file in mongo.env backend.env; do
        target="$file"
        if [ "$file" = backend.env ]; then target=backend/.env.local; fi
        if [ ! -s "$RELEASE_DIR/$file" ] ||
           { [ -e "$target" ] && ! cmp -s "$target" "$RELEASE_DIR/$file"; }; then
            echo "Missing or changed $file; refusing deployment (reconcile the VM file and Jenkins credential intentionally before retrying)"
            exit 1
        fi
    done
    if [ ! -e mongo.env ]; then install -m 600 "$RELEASE_DIR/mongo.env" mongo.env; fi
    if [ ! -e backend/.env.local ]; then install -m 600 "$RELEASE_DIR/backend.env" backend/.env.local; fi
    chmod 600 mongo.env backend/.env.local
    chmod 700 "$RELEASE_DIR/deploy-azure.sh" "$RELEASE_DIR/mongo-backup.sh" "$RELEASE_DIR/check-readiness.sh"
    COMPOSE_FILE="$RELEASE_DIR/docker-compose.azure.yml"
    BACKUP_SCRIPT="$RELEASE_DIR/mongo-backup.sh"
fi

compose() {
    docker compose -p "$DEPLOY_PROJECT" --project-directory "$APP_DIR" -f "$COMPOSE_FILE" "${OVERLAYS[@]}" "$@"
}

publish_files() {
    if [ -n "${RELEASE_DIR:-}" ]; then
        mv "$RELEASE_DIR/"{deploy-azure.sh,mongo-backup.sh,check-readiness.sh,docker-compose.azure.yml,release.json} .
        COMPOSE_FILE=docker-compose.azure.yml
    fi
}

echo 'Starting CentralLog deployment'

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

    cleanup_tmp
    TMP_DOCKER_CONFIG=""
}

echo 'Pulling release images'
pull_images

# ------------------------------------------------------------ health check
check_health() {
    local attempts="${1:-${HEALTH_ATTEMPTS:-20}}" frontend api
    local tls_args=()
    if [ -e https.enabled ]; then
        tls_args=(--resolve centrallog.indiasouthcentral.cloudapp.azure.com:443:127.0.0.1)
    fi
    for attempt in $(seq 1 "$attempts"); do
        frontend=$(curl -s "${tls_args[@]}" --max-time 5 -o /dev/null -w '%{http_code}' "${APP_URL}/" || true)
        api=$(curl -s "${tls_args[@]}" --max-time 5 -o /dev/null -w '%{http_code}' "${APP_URL}/api/ready" || true)

        if [ "$frontend" = "200" ] && [ "$api" = "200" ]; then
            echo "Frontend health check (${APP_URL}/): PASSED"
            echo 'Backend readiness via Nginx: PASSED'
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
        printf 'BACKEND_IMAGE=%s\nFRONTEND_IMAGE=%s\n' "$1" "$2" > .env.new &&
        mv .env.new .env
    )
}

# ------------------------------------------------------------ first deploy
OLD_BACKEND=$(docker container inspect "$BACKEND_CONTAINER" --format '{{.Config.Image}}' 2>/dev/null || true)
OLD_FRONTEND=$(docker container inspect "$FRONTEND_CONTAINER" --format '{{.Config.Image}}' 2>/dev/null || true)
OLD_MONGO=$(docker container inspect "$MONGO_CONTAINER" --format '{{.Config.Image}}' 2>/dev/null || true)

# A clean VM has neither a saved release nor any application containers.
if [ ! -e .env ] && [ -z "$OLD_BACKEND$OLD_FRONTEND$OLD_MONGO" ]; then
    echo "===== FIRST DEPLOYMENT (no verified previous version) ====="
    BACKEND_IMAGE="$NEW_BACKEND" FRONTEND_IMAGE="$NEW_FRONTEND" \
        compose pull --policy missing mongodb
    BACKEND_IMAGE="$NEW_BACKEND" FRONTEND_IMAGE="$NEW_FRONTEND" \
        compose up -d --no-build --pull never

    if ! check_health 40; then
        echo "ERROR: first deployment failed health verification"
        BACKEND_IMAGE="$NEW_BACKEND" FRONTEND_IMAGE="$NEW_FRONTEND" compose ps
        exit 1
    fi

    save_version "$NEW_BACKEND" "$NEW_FRONTEND"
    publish_files
    compose ps
    echo 'First deployment succeeded'
    exit 0
fi

if [ ! -f .env ] || [ -z "$OLD_BACKEND" ] || [ -z "$OLD_FRONTEND" ] || [ -z "$OLD_MONGO" ]; then
    echo 'Inconsistent deployment state; refusing to replace containers'
    exit 1
fi

valid_image "$OLD_BACKEND" "$BACKEND_REPO" && valid_image "$OLD_FRONTEND" "$FRONTEND_REPO" || {
    echo 'Previous release references are invalid'; exit 1;
}
grep -Fx "BACKEND_IMAGE=$OLD_BACKEND" .env >/dev/null &&
grep -Fx "FRONTEND_IMAGE=$OLD_FRONTEND" .env >/dev/null || {
    echo 'Saved release does not match running containers'; exit 1;
}

echo "Previous backend:  ${OLD_BACKEND}"
echo "Previous frontend: ${OLD_FRONTEND}"
echo "New backend:       ${NEW_BACKEND}"
echo "New frontend:      ${NEW_FRONTEND}"

# Rollback requires the previous images to still be present locally.
docker image inspect "$OLD_BACKEND" >/dev/null
docker image inspect "$OLD_FRONTEND" >/dev/null

rollback() {
    echo "===== ROLLING BACK TO ${OLD_BACKEND} / ${OLD_FRONTEND} ====="
    if [ -n "${RELEASE_DIR:-}" ] && [ -f docker-compose.azure.yml ]; then
        COMPOSE_FILE=docker-compose.azure.yml
    fi
    if BACKEND_IMAGE="$OLD_BACKEND" FRONTEND_IMAGE="$OLD_FRONTEND" \
        compose up -d --no-build --pull never --no-deps --force-recreate backend frontend \
        && check_health; then
        save_version "$OLD_BACKEND" "$OLD_FRONTEND" || return 1
        echo "Rollback completed successfully"
    else
        echo "ERROR: Rollback failed. Manual intervention required."
        return 1
    fi
}

# Only replace a healthy system with a verified rollback target.
if ! check_health; then
    echo "Current application is unhealthy. Deployment cancelled."
    exit 1
fi

# A successful dump also confirms that the existing MongoDB is running.
[ -x "$BACKUP_SCRIPT" ] || { echo 'MongoDB backup script is missing'; exit 1; }
echo 'Taking pre-deployment MongoDB backup'
"$BACKUP_SCRIPT"

echo 'Deploying verified release'
if ! BACKEND_IMAGE="$NEW_BACKEND" FRONTEND_IMAGE="$NEW_FRONTEND" \
    compose up -d --no-build --pull never --no-deps --force-recreate backend frontend; then
    rollback || exit 3
    exit 1
fi

echo "===== VERIFYING NEW DEPLOYMENT ====="
if ! check_health; then
    echo "New deployment failed health verification"
    rollback || exit 3
    exit 1
fi

if ! save_version "$NEW_BACKEND" "$NEW_FRONTEND"; then
    echo "Failed to save deployment version"
    rollback || exit 3
    exit 1
fi

publish_files
echo 'Deployment succeeded'
compose ps
