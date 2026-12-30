#!/usr/bin/env bash
# Run with Bash from the windows-finalization checkout.
set -euo pipefail

usage() {
    cat <<'EOF'
Set JENKINS_URL and JENKINS_USER. Use HTTPS or a trusted localhost tunnel.
Curl prompts for the Jenkins API token on each authenticated request.

bash jenkins-api.sh jobs
bash jenkins-api.sh verify-config
bash jenkins-api.sh plugins
bash jenkins-api.sh lint
bash jenkins-api.sh build CI|CD NUMBER
bash jenkins-api.sh queue QUEUE_ID
bash jenkins-api.sh release CI_BUILD_NUMBER
bash jenkins-api.sh trigger-ci --approved-publish
bash jenkins-api.sh trigger-cd CI_BUILD_NUMBER --approved-deploy
EOF
}

if [[ $# == 0 || ${1:-} == --help ]]; then
    usage
    exit 0
fi

: "${JENKINS_URL:?Set JENKINS_URL to the controller base URL}"
: "${JENKINS_USER:?Set JENKINS_USER to your Jenkins username}"
[[ "$JENKINS_USER" != *:* ]] || { echo 'Use a username only. Curl prompts for the token.' >&2; exit 2; }
base=${JENKINS_URL%/}
case "$base" in
    https://*) ;;
    http://localhost|http://localhost:*|http://localhost/*|http://127.0.0.1|http://127.0.0.1:*|http://127.0.0.1/*) ;;
    *) echo 'Use HTTPS or an approved trusted localhost tunnel.' >&2; exit 2 ;;
esac
# Refuse embedded credentials, URI query fragments and malformed hostnames.
[[ "$base" != *[@?#]* && "$base" =~ ^https?://[a-zA-Z0-9.-]+(:[0-9]+)?(/[^[:space:]]*)?$ ]] || {
    echo 'Use a plain controller base URL without credentials or query parameters.' >&2
    exit 2
}

ci="$base/job/CentralLog-CI"
cd="$base/job/CentralLog-CD"

request() {
    curl -q --fail --silent --show-error --globoff --connect-timeout 10 --max-time 60 \
        --user "$JENKINS_USER" "$@"
}

number() {
    [[ ${1:-} =~ ^[1-9][0-9]*$ ]] || { echo 'Expected a positive build or queue number.' >&2; exit 2; }
}

verify_config() {
    local item=$1
    local job=$2
    request "$job/config.xml" | python3 -c '
import sys
import xml.etree.ElementTree as ET

item = sys.argv[1]
root = ET.parse(sys.stdin).getroot()
definition = root.find("definition")
expected_repository = "https://github.com/Devops-Log/log-aggregation-analysis.git"
expected_branch = "*/windows-finalization"
checks = {
    "Pipeline script from SCM": definition is not None and
        definition.get("class", "").endswith(".CpsScmFlowDefinition"),
    "Git repository": root.findtext("definition/scm/userRemoteConfigs/hudson.plugins.git.UserRemoteConfig/url") ==
        expected_repository,
    "branch specifier": root.findtext("definition/scm/branches/hudson.plugins.git.BranchSpec/name") ==
        expected_branch,
    "script path": root.findtext("definition/scriptPath") == "Jenkinsfile." + item.lower(),
}
if item == "CI":
    copies = root.findall("./properties/hudson.plugins.copyartifact.CopyArtifactPermissionProperty/projectNameList/string")
    checks["exact source copy allowlist"] = [entry.text for entry in copies] == ["CentralLog-CD"]
else:
    triggers = [
        trigger
        for group in root.findall("./properties/org.jenkinsci.plugins.workflow.job.properties.PipelineTriggersJobProperty/triggers")
        + root.findall("./triggers")
        for trigger in group
    ]
    parameters = root.findall("./properties/hudson.model.ParametersDefinitionProperty/parameterDefinitions/*")
    checks["no automatic triggers"] = not triggers
    checks["CI_BUILD_NUMBER string parameter with blank default"] = (
        len(parameters) == 1 and parameters[0].tag == "hudson.model.StringParameterDefinition"
        and parameters[0].findtext("name") == "CI_BUILD_NUMBER"
        and not parameters[0].findtext("defaultValue")
    )
for label, passed in checks.items():
    status = "OK" if passed else "CHECK"
    print(f"{item} {status} {label}")
sys.exit(0 if all(checks.values()) else 1)
' "$item"
}

trigger() {
    local headers location
    headers=$(request --dump-header - --output /dev/null --request POST "$@")
    if ! grep -Eq '^HTTP/[^ ]+ 201([[:space:]]|$)' <<< "$headers"; then
        echo 'Jenkins did not confirm HTTP 201. Check Build Queue before retrying.' >&2
        return 1
    fi
    location=$(awk 'tolower($1)=="location:" { sub(/\r$/, ""); print }' <<< "$headers")
    if [[ -z "$location" ]]; then
        echo 'Jenkins returned HTTP 201 without a queue Location. Check Build Queue before retrying.' >&2
        return 1
    fi
    printf '%s\n' "$location"
}

case "$1" in
    jobs)
        request "$base/api/json?tree=jobs[name,url,buildable,inQueue,lastBuild[number,result,building]]"
        ;;
    verify-config)
        command -v python3 >/dev/null || { echo 'Python 3 is required for verify-config. Use the Jenkins UI.' >&2; exit 2; }
        verification=0
        verify_config CI "$ci" || verification=1
        verify_config CD "$cd" || verification=1
        exit "$verification"
        ;;
    plugins)
        request "$base/pluginManager/api/json?tree=plugins[shortName,version,active,enabled]"
        ;;
    lint)
        for pipeline in Jenkinsfile.ci Jenkinsfile.cd; do
            result=$(git show "8b74938:$pipeline" | request --form 'jenkinsfile=<-' "$base/pipeline-model-converter/validate")
            if ! grep -Fxq 'Jenkinsfile successfully validated.' <<< "$result"; then
                printf '%s\n' "$result" >&2
                exit 1
            fi
            printf '%s validated by controller\n' "$pipeline"
        done
        ;;
    build)
        number "${3:-}"
        case "${2:-}" in
            CI) job=$ci ;;
            CD) job=$cd ;;
            *) usage >&2; exit 2 ;;
        esac
        request "$job/$3/api/json?tree=number,building,result,url,artifacts[fileName,relativePath]"
        ;;
    queue)
        number "${2:-}"
        request "$base/queue/item/$2/api/json?tree=why,cancelled,executable[number,url]"
        ;;
    release)
        number "${2:-}"
        request "$ci/$2/artifact/release.json"
        ;;
    trigger-ci)
        [[ ${2:-} == --approved-publish ]] || { usage >&2; exit 2; }
        trigger "$ci/build"
        ;;
    trigger-cd)
        number "${2:-}"
        [[ ${3:-} == --approved-deploy ]] || { usage >&2; exit 2; }
        trigger --data-urlencode "CI_BUILD_NUMBER=$2" "$cd/buildWithParameters"
        ;;
    *) usage >&2; exit 2 ;;
esac
