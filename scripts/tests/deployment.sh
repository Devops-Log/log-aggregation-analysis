#!/usr/bin/env bash
# Exercise the staged CD path with a disposable filesystem and no Docker daemon.
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export APP_DIR="$tmp/app" RELEASE_DIR="$tmp/app/incoming"
export PATH="$tmp/bin:$PATH" HEALTH_ATTEMPTS=1
mkdir -p "$tmp/bin" "$APP_DIR/backend"
unset DOCKERHUB_LOGIN BACKEND_REPO FRONTEND_REPO BACKEND_CONTAINER FRONTEND_CONTAINER MONGO_CONTAINER

cat > "$tmp/bin/docker" <<'MOCK'
#!/usr/bin/env bash
set -eu
echo "$*" >> calls
case "$1 $2" in
    'container inspect') cat "$3" ;;
    'image inspect'|'pull --quiet') exit 0 ;;
    'compose -p')
        case " $* " in
            *' pull --policy missing mongodb '*) touch mongo-image ;;
            *' up '*)
                test -f mongo-image
                echo mongo:7 > centrallog-mongodb
                echo "$BACKEND_IMAGE" > centrallog-backend
                echo "$FRONTEND_IMAGE" > centrallog-frontend
                echo "$7" >> applied
                ;;
            *' config --quiet '*|*' ps '*) exit 0 ;;
            *) exit 2 ;;
        esac ;;
    *) exit 2 ;;
esac
MOCK
cat > "$tmp/bin/curl" <<'MOCK'
#!/usr/bin/env bash
echo "curl $*" >> calls
if grep -q 'dddddddd' centrallog-frontend; then echo 503; else echo 200; fi
MOCK
chmod +x "$tmp/bin/"*

stage() {
    mkdir -p "$RELEASE_DIR"
    cp scripts/deploy-azure.sh scripts/check-readiness.sh docker-compose.azure.yml "$RELEASE_DIR/"
    echo fixture > "$RELEASE_DIR/mongo.env"
    echo fixture > "$RELEASE_DIR/backend.env"
    printf '{"buildNumber":"%s"}\n' "$1" > "$RELEASE_DIR/release.json"
    printf '#!/bin/sh\ntest ! -f fail-backup && touch backed-up\n' > "$RELEASE_DIR/mongo-backup.sh"
}
backend="city2484/centrallog-backend@sha256:$(printf 'a%.0s' {1..64})"
frontend="city2484/centrallog-frontend@sha256:$(printf 'b%.0s' {1..64})"
bad="city2484/centrallog-frontend@sha256:$(printf 'd%.0s' {1..64})"

reject() {
    if bash "$RELEASE_DIR/deploy-azure.sh" "$backend" "$1" > "$tmp/log" 2>&1; then
        echo 'Expected deployment to fail' >&2
        exit 1
    fi
    grep -Fq "$2" "$tmp/log" || { cat "$tmp/log"; exit 1; }
    cmp "$tmp/verified" "$APP_DIR/release.json"
    grep -Fxq "FRONTEND_IMAGE=$frontend" "$APP_DIR/.env"
    grep -Fxq "$frontend" "$APP_DIR/centrallog-frontend"
}

stage 1
bash "$RELEASE_DIR/deploy-azure.sh" "$backend" "$frontend"
cp "$APP_DIR/release.json" "$tmp/verified"
test "$(stat -c %a "$APP_DIR/mongo.env")" = 600
test ! -e "$APP_DIR/backed-up"
stage 2
echo changed > "$RELEASE_DIR/backend.env"
reject "$bad" 'Missing or changed backend.env'
grep -Fxq fixture "$APP_DIR/backend/.env.local"
stage 2
mv "$APP_DIR/centrallog-mongodb" "$tmp/mongo"
reject "$bad" 'Inconsistent deployment state'
mv "$tmp/mongo" "$APP_DIR/centrallog-mongodb"
touch "$APP_DIR/fail-backup"
reject "$bad" 'Taking pre-deployment MongoDB backup'
test "$(wc -l < "$APP_DIR/applied")" -eq 1
rm "$APP_DIR/fail-backup"
reject "$bad" 'Rollback completed successfully'
test -e "$APP_DIR/backed-up"
test "$(wc -l < "$APP_DIR/applied")" -eq 3
tail -1 "$APP_DIR/applied" | grep -Fxq 'docker-compose.azure.yml'
echo 'Staged deployment checks passed'
stage 3
(
    flock -n 8
    reject "$frontend" 'Another deployment is in progress'
) 8>"$APP_DIR/.deploy.lock"
echo 'Concurrent deployment rejection passed'
test -x "$APP_DIR/check-readiness.sh"
touch "$APP_DIR/https.enabled" "$APP_DIR/monitoring.enabled"
cat > "$APP_DIR/docker-compose.https-app.yml" <<< 'services: {}'
cat > "$APP_DIR/docker-compose.monitoring-app.yml" <<< 'services: {}'
stage 4
: > "$APP_DIR/calls"
reject "$bad" 'Rollback completed successfully'
grep -Fq "docker-compose.https-app.yml" "$APP_DIR/calls"
grep -Fq "docker-compose.monitoring-app.yml" "$APP_DIR/calls"
grep -Fq -- "--resolve centrallog.indiasouthcentral.cloudapp.azure.com:443:127.0.0.1" "$APP_DIR/calls"
rm -f "$APP_DIR/https.enabled" "$APP_DIR/monitoring.enabled" "$APP_DIR/docker-compose.https-app.yml" "$APP_DIR/docker-compose.monitoring-app.yml"
echo 'HTTPS and monitoring overlay preservation checks passed'
