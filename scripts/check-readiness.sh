#!/usr/bin/env bash
set -euo pipefail
APP_DIR="${APP_DIR:-/opt/centrallog}"
url=http://127.0.0.1
tls_args=()
if [ -e "$APP_DIR/https.enabled" ]; then
    url=https://centrallog.indiasouthcentral.cloudapp.azure.com
    tls_args=(--resolve centrallog.indiasouthcentral.cloudapp.azure.com:443:127.0.0.1)
fi
for path in / /api/ready; do
    code=$(curl --silent --show-error "${tls_args[@]}" --max-time 5 -o /dev/null -w '%{http_code}' "$url$path")
    [ "$code" = 200 ] || { echo "Readiness failed for $path (HTTP $code)" >&2; exit 1; }
done
echo 'Application readiness passed'
