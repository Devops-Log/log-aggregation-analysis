#!/usr/bin/env bash
#
# CentralLog MongoDB backup (runs on the Azure VM).
#
# Writes a gzipped mongodump archive of all databases to
# ${APP_DIR}/backups and keeps the newest ${KEEP_BACKUPS} archives.
# Credentials are read inside the container from MONGO_INITDB_ROOT_* (if
# set via mongo.env) and are never printed or written to disk.
#
# NOTE: backups live on the same OS disk as the database. Copy them off the
# VM for real disaster recovery.

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/centrallog}"
BACKUP_DIR="${BACKUP_DIR:-${APP_DIR}/backups}"
KEEP_BACKUPS="${KEEP_BACKUPS:-7}"
CONTAINER="${MONGO_CONTAINER:-centrallog-mongodb}"
[[ "$KEEP_BACKUPS" =~ ^[1-9][0-9]*$ ]] || { echo 'KEEP_BACKUPS must be a positive integer'; exit 2; }

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="${BACKUP_DIR}/centrallog-${STAMP}.archive.gz"

umask 077
trap 'rm -f "${TARGET}.partial"' EXIT
# shellcheck disable=SC2016  # variables expand inside the container
docker exec "$CONTAINER" sh -c '
    if [ -n "${MONGO_INITDB_ROOT_USERNAME:-}" ]; then
        exec mongodump --quiet --archive --gzip \
            --username "$MONGO_INITDB_ROOT_USERNAME" \
            --password "$MONGO_INITDB_ROOT_PASSWORD" \
            --authenticationDatabase admin
    else
        exec mongodump --quiet --archive --gzip
    fi' > "${TARGET}.partial"

test -s "${TARGET}.partial"
gzip -t "${TARGET}.partial"

mv "${TARGET}.partial" "$TARGET"
echo "$(date -u +%FT%TZ) backup written: $TARGET ($(du -h "$TARGET" | cut -f1))"

# Retention
ls -1t "${BACKUP_DIR}"/centrallog-*.archive.gz 2>/dev/null \
    | tail -n +"$((KEEP_BACKUPS + 1))" \
    | xargs -r rm -f
