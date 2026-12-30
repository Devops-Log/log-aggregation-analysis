#!/usr/bin/env bash
# Scan the exact edge and monitoring images without mounting a Docker socket.
set -euo pipefail
cd "$(dirname "$0")/.."

# Local review scans the same pinned content before registry publication.
# CI always uses --pull so unpublished or unavailable references fail closed.
mode="${1:---pull}"
[[ "$#" -le 1 && ( "$mode" == --pull || "$mode" == --local ) ]] || {
    echo 'Usage: scan-infrastructure.sh [--pull|--local]' >&2; exit 2;
}

TRIVY_IMAGE="${TRIVY_IMAGE:-aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36}"
[[ "$TRIVY_IMAGE" =~ ^aquasec/trivy@sha256:[a-f0-9]{64}$ ]] || { echo 'Scanner must be digest-pinned' >&2; exit 2; }
REPORT_DIR="${REPORT_DIR:-.operator-snapshots/infrastructure-scan}"
mkdir -p "$REPORT_DIR"
REPORT_DIR="$(cd "$REPORT_DIR" && pwd -P)"
CACHE_DIR="${TRIVY_CACHE_DIR:-$REPORT_DIR/cache}"
mkdir -p "$CACHE_DIR"
CACHE_DIR="$(cd "$CACHE_DIR" && pwd -P)"
mount_reports="$REPORT_DIR"
mount_cache="$CACHE_DIR"
if command -v cygpath >/dev/null 2>&1; then
    mount_reports="$(cygpath -w "$REPORT_DIR")"
    mount_cache="$(cygpath -w "$CACHE_DIR")"
    export MSYS_NO_PATHCONV=1
fi

archive=
cleanup() { if [ -n "$archive" ]; then rm -f -- "$archive"; fi; }
trap cleanup EXIT
mapfile -t images < <(awk '/^[[:space:]]+image: / {print $2}' docker-compose.https.yml docker-compose.monitoring.yml)
[ "${#images[@]}" -eq 6 ] || { echo 'Expected all six infrastructure images; review inventory' >&2; exit 2; }
failed=0
index=0
for slot in {1..6}; do
    rm -f -- "$REPORT_DIR/infrastructure-$slot.json" "$REPORT_DIR/infrastructure-$slot.image.txt"
done
for image in "${images[@]}"; do
    [[ "$image" =~ ^[a-z0-9./_-]+:[a-zA-Z0-9_.-]+@sha256:[a-f0-9]{64}$ ]] || { echo 'Every infrastructure image must be version- and digest-pinned' >&2; exit 2; }
    index=$((index + 1))
    report="infrastructure-$index.json"
    archive="$REPORT_DIR/infrastructure-$index.tar"
    # Remove only the prior report for this slot so a failed scan cannot look fresh.
    rm -f -- "$REPORT_DIR/$report"
    printf '%s\n' "$image" > "$REPORT_DIR/infrastructure-$index.image.txt"
    if [ "$mode" = --pull ]; then
        docker pull --platform linux/amd64 "$image"
    fi
    docker image save --platform linux/amd64 -o "$mount_reports/infrastructure-$index.tar" "$image"
    echo "Scanning $image"
    if ! docker run --rm \
        --mount "type=bind,source=$mount_cache,target=/root/.cache/trivy" \
        --mount "type=bind,source=$mount_reports,target=/scan" \
        "$TRIVY_IMAGE" image --input "/scan/infrastructure-$index.tar" \
        --cache-backend memory --scanners vuln --pkg-types os,library --detection-priority comprehensive --severity HIGH,CRITICAL \
        --exit-code 1 --timeout 15m --no-progress --format json --output "/scan/$report"; then
        failed=1
    fi
    [ -s "$REPORT_DIR/$report" ] || failed=1
    # All six images contain Go applications. Reject an apparently clean report
    # if the expected language scan did not run.
    if ! grep -Eq '"Type"[[:space:]]*:[[:space:]]*"gobinary"' "$REPORT_DIR/$report"; then
        echo "Missing Go binary scan coverage: $report" >&2
        failed=1
    fi
    # Prometheus and cAdvisor are static scratch images. The other four images
    # have distro packages and must also produce an OS-package result.
    if [[ "$index" != 2 && "$index" != 6 ]] &&
       ! grep -Eq '"Class"[[:space:]]*:[[:space:]]*"os-pkgs"' "$REPORT_DIR/$report"; then
        echo "Missing OS package scan coverage: $report" >&2
        failed=1
    fi
    cleanup
    archive=
done
if [ "$failed" -ne 0 ]; then
    echo 'Infrastructure security gate failed; inspect reports or scanner errors' >&2
    exit 1
fi
echo 'All six infrastructure images passed the HIGH/CRITICAL security gate'
