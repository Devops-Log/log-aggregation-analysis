#!/usr/bin/env bash
# Exercise security-gate failure handling without a daemon or registry access.
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
export REPORT_DIR="$tmp/reports" PATH="$tmp/bin:$PATH"
cat > "$tmp/bin/docker" <<'MOCK'
#!/usr/bin/env bash
set -eu
case "$1 $2" in
  'pull --platform') touch "$REPORT_DIR/pull-observed"; exit 0 ;;
  'image save')
    while [ "$1" != '-o' ]; do shift; done
    touch "$2"
    ;;
  'run --rm')
    # OS-packaged binaries must retain upstream dependency coverage.
    [[ " $* " == *' --detection-priority comprehensive '* ]] || exit 2
    [[ " $* " == *' --severity HIGH,CRITICAL '* ]] || exit 2
    [[ " $* " == *' --pkg-types os,library '* ]] || exit 2
    [[ " $* " == *' --exit-code 1 '* ]] || exit 2
    while [ "$1" != '--output' ]; do shift; done
    report="${2##*/}"
    if [ "${TEST_MISSING:-0}" = 1 ]; then exit 0; fi
    if [ "${TEST_EMPTY:-0}" = 1 ]; then
        printf '{"Results":[]}\n' > "$REPORT_DIR/$report"
    elif [ "${TEST_NO_OS:-0}" = 1 ]; then
        printf '{"Results":[{"Type":"gobinary","Vulnerabilities":[]}]}\n' > "$REPORT_DIR/$report"
    else
        printf '{"Results":[{"Type":"gobinary","Vulnerabilities":[]},{"Class":"os-pkgs","Type":"debian","Vulnerabilities":[]}]}\n' > "$REPORT_DIR/$report"
    fi
    if [ "${TEST_FINDING:-0}" = 1 ] && [ "$report" = infrastructure-2.json ]; then exit 1; fi
    ;;
  *) exit 2 ;;
esac
MOCK
chmod +x "$tmp/bin/docker"
bash scripts/scan-infrastructure.sh > "$tmp/output"
[ "$(find "$REPORT_DIR" -name '*.json' | wc -l)" -eq 6 ]
[ "$(find "$REPORT_DIR" -name '*.tar' | wc -l)" -eq 0 ]
[ -f "$REPORT_DIR/pull-observed" ]
rm "$REPORT_DIR/pull-observed"
bash scripts/scan-infrastructure.sh --local > "$tmp/output"
[ ! -e "$REPORT_DIR/pull-observed" ]
if TEST_NO_OS=1 bash scripts/scan-infrastructure.sh > "$tmp/output" 2>&1; then
    echo 'Missing expected OS coverage must fail the gate' >&2; exit 1
fi
if TEST_FINDING=1 bash scripts/scan-infrastructure.sh > "$tmp/output" 2>&1; then
    echo 'A finding must fail the gate' >&2; exit 1
fi
[ -s "$REPORT_DIR/infrastructure-6.json" ]
if TEST_MISSING=1 bash scripts/scan-infrastructure.sh > "$tmp/output" 2>&1; then
    echo 'Missing reports must fail the gate' >&2; exit 1
fi
[ "$(find "$REPORT_DIR" -name '*.json' | wc -l)" -eq 0 ]
if TEST_EMPTY=1 bash scripts/scan-infrastructure.sh > "$tmp/output" 2>&1; then
    echo 'Absent language coverage must fail the gate' >&2; exit 1
fi
if TRIVY_IMAGE=aquasec/trivy:latest bash scripts/scan-infrastructure.sh > "$tmp/output" 2>&1; then
    echo 'An unpinned scanner must fail the gate' >&2; exit 1
fi
echo 'Infrastructure gate tests passed: success, findings, missing/stale reports, scan coverage, scanner pin and archive cleanup'
