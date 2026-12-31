# CentralLog CI/CD handoff

Source reviewed at `8b74938729f115c4f7df0980101868aad8bb3435` on `windows-finalization`. Repository `https://github.com/Devops-Log/log-aggregation-analysis.git`. This is an execution checklist. Jenkins and Azure execution remain pending.

## Current completion and access

The three custom infrastructure images are published at their Compose digests. All six infrastructure images passed the registry-pull HIGH/CRITICAL gate. Grafana runtime validation confirmed an empty unsigned-plugin allowlist and a working Prometheus datasource/dashboard. CI now includes an Infrastructure Security Gate before application image builds. Jenkins and live Azure execution remain unverified.

On the university Ubuntu machine, Jenkins is http://localhost:8080, with jobs at /job/CentralLog-CI/ and /job/CentralLog-CD/. Those localhost URLs do not reach the university machine from Windows. Use approved remote access or run these steps on the university machine. Do not expose the controller publicly to make these URLs reachable.

## University access window

| Minutes | CI lane | CD preparation lane |
| --- | --- | --- |
| 0–5 | Open the existing CI job. Verify SCM, plugins, the trusted agent and publish authorization. Have the administrator retire the exposed agent identity and bring the replacement online. | Get the Azure owner's confirmation of the target IP, host-key fingerprint, `deploy` public key, source CIDRs, VM availability and permitted demo scope. |
| 5–10 | Confirm the CI credential and source artifact allowlist. Validate the CI Jenkinsfile and start **one fresh CI build** once publishing is approved. Record its queue and build number. | Verify the manual CD job, installed steps, parameter and credential IDs. Validate the CD Jenkinsfile. |
| 10–20 | Monitor Checkout, Verify Docker, tests, audits and Trivy. Keep passing checks intact if the job encounters a gate. | Configure CD credentials with delegated permissions, confirm host pin and exact env-file inputs, and verify the CI allowlist persists. |
| 20–30 | Record CI result and artifact URL. If CI is still running, leave it running subject to university policy and arrange later access to read the result. | Start a fresh CD build only after CI succeeds, `release.json` matches the selected commit, and deployment is approved. Otherwise leave CD prepared and untriggered. Record queue/build number and owner for follow-up. |

CI has a 90-minute timeout and CD a 45-minute timeout. The 30-minute goal is to launch approved work and confirm the handoff status. Cold pulls, audits and Trivy can outlast access. CD configuration can proceed while CI runs. CD execution uses the completed CI release and allocates a `rootless-docker` executor, so wait for CI before starting it.

## Job configuration

Open each existing job → **Configure** → **Pipeline**. Keep the jobs at the Jenkins root. Use **Pipeline script from SCM**, **Git**, the repository above, branch specifier `*/windows-finalization`, and these case-sensitive paths.

| Job | Script Path | Trigger or parameter |
| --- | --- | --- |
| `CentralLog-CI` | `Jenkinsfile.ci` | Manual first run, no parameters. |
| `CentralLog-CD` | `Jenkinsfile.cd` | Manual. Uncheck auto/webhook/upstream triggers. String parameter `CI_BUILD_NUMBER`, default empty, positive decimal CI run number. |

If CD shows **Build Now**, use **Configure → This project is parameterized → String Parameter** to prime the same definition, subject to Job/Configure. A fresh Declarative job may register its parameter only during its first execution. If UI configuration is unavailable, involve the job owner. An approved blank-parameter bootstrap fails before binding deployment credentials or reaching SSH. Keep existing legacy Jenkins jobs and their triggers outside this work.

SCM credentials are optional for anonymous read. If required by repository visibility or policy, choose the existing read-only GitHub HTTPS username/token credential in the job SCM configuration. Its ID is assigned by the controller, with no SCM credential ID specified in these Jenkinsfiles. Verify the Jenkins checkout SHA against the reviewed commit or the approved successor. CI and CD each check out branch head. CD checks artifact consistency but does not compare its own checkout to the CI commit.

### Permissions and artifact copy

- Operator account: **Overall/Read**, **Job/Read** for both jobs, **Job/Build** for the jobs it will start, and **Run/Artifacts** if that optional permission is enabled. **Job/Configure** is for delegated configurators. **Job/ExtendedRead** or **Job/Configure** is needed for the protected job configuration GET. Tight control of Configure and Replay matters because the jobs can bind credentials.
- On **source** `CentralLog-CI → Configure → General → Permission to Copy Artifact`, set **Projects to allow copy artifacts** to exactly `CentralLog-CD`. Save and verify after the first CI run. Keep Copy Artifact in Production mode. If the UI field is unavailable, ask the job owner/admin to provide the equivalent source job property. An approved Jenkinsfile change would use `options { copyArtifactPermission('CentralLog-CD') }` on CI. It is absent at this commit.
- If the controller uses restricted build identities, ensure the effective CD build identity can read `CentralLog-CI` and the selected run. `waitForBuild` uses the full Jenkins run identifier `CentralLog-CI#N` before the artifact allowlist is consulted. If using authorization by build identity instead of the explicit source allowlist, scope access to this CI job and its artifacts. Grant Agent/Build to the applicable build identities only where the controller enforces it. CD does not require permission to trigger or cancel CI.
- Preserve the selected build and artifact through deployment. A green run with a deleted or inaccessible artifact cannot be deployed.

### Plugins

Confirm **Manage Jenkins → Plugins → Installed**, or ask the administrator to check. Include dependencies resolved by the controller's update center.

| Plugin ID | Purpose |
| --- | --- |
| `workflow-aggregator`, `pipeline-model-definition` | Pipeline suite and Declarative syntax. Required Pipeline capabilities include `workflow-job`, `workflow-cps`, `workflow-scm-step`, `workflow-durable-task-step`, `workflow-basic-steps` and their dependencies. |
| `git` (pulls in `git-client`) | Git SCM and explicit checkout. |
| `timestamper` | `timestamps()` in both jobs. |
| `pipeline-build-step` | `waitForBuild runId: "CentralLog-CI#N", propagate: false`; verify a patched version at least `601.v6d4c6d1a_9dc7` and supported by the controller core. |
| `copyartifact` | `copyArtifacts`, `specific` selector, fingerprinting and source allowlist. Use a patched core-compatible release. Version `805.v9d1393350780` requires core 2.541.3. |
| `credentials`, `credentials-binding`, `plain-credentials`, `ssh-credentials` | Credential store, `withCredentials`, Secret file and SSH private key binding. |

In **Pipeline Syntax → Snippet Generator**, verify `waitForBuild`, `copyArtifacts` with Specific build, and `withCredentials` with username/password, SSH key and file bindings. CD uses OpenSSH binaries directly. SSH Agent, Docker Pipeline, GitHub integration and Pipeline Utility Steps are unnecessary for these Jenkinsfiles. Plugin installation/upgrades and any controller restart require the administrator. [Build Step advisory](https://www.jenkins.io/security/advisory/2026-09-02/) · [Build Step DSL](https://www.jenkins.io/doc/pipeline/steps/pipeline-build-step/) · [Copy Artifact](https://plugins.jenkins.io/copyartifact/) · [Credentials Binding](https://plugins.jenkins.io/credentials-binding/)

### Credentials

Use **Manage Jenkins → Credentials → the authorized store/domain → Add Credentials**. Select the narrowest supported scope visible to the intended trusted job. For the current root-level jobs the controller credential store may be required. Within that store use job-usable **Global** scope rather than **System**. Verify the IDs through the corresponding binding dropdown. Restrict access to the agent and the ability to edit or replay these jobs.

| Job | Exact ID | Kind | Value or contract |
| --- | --- | --- | --- |
| CI | `docker-hub-creds` | Username with password | Username of the account authorized to push to both `city2484/centrallog-backend` and `city2484/centrallog-frontend`. Password field is the approved Docker Hub read/write access token. |
| CD | `azure-ssh-key` | SSH Username with private key | Username `deploy`. Dedicated key matching the public key provisioned by the Azure owner. Current BatchMode SSH must be able to use the identity noninteractively. Supply only the public key to the infrastructure owner. |
| CD | `azure-known-hosts` | Secret file | OpenSSH known_hosts entry for the exact configured host `172.198.74.235`. Obtain the host key and verify its fingerprint out of band with the owner before upload. |
| CD | `azure-mongo-env` | Secret file | LF file with `MONGO_INITDB_ROOT_USERNAME` and `MONGO_INITDB_ROOT_PASSWORD`. Optionally include `MONGO_INITDB_DATABASE=centrallog`. On upgrade match the existing VM file byte-for-byte. |
| CD | `azure-backend-env` | Secret file | LF file with `MONGO_URI`, `JWT_SECRET`, and `CORS_ORIGIN`. On upgrade match the existing VM file byte-for-byte. |

For a fresh deployment using the initialization account, the URI format is `mongodb://USER:URI_ENCODED_PASSWORD@mongodb:27017/centrallog?authSource=admin`. Keep the original password in the MongoDB env file. Use a privately generated `openssl rand -hex 32` value for `JWT_SECRET`. The production validator requires ≥32 characters, ≥12 distinct characters, and rejects placeholder-like values. Set `CORS_ORIGIN` to the exact approved browser origin without a trailing slash or path. Compose sets `NODE_ENV=production` and `PORT=5000`. Keep all credential files and tokens out of the checkout and screenshots. Use `docker compose config --quiet` for validation.

### Rotate the exposed inbound agent identity

Coordinate with the controller administrator and the Ubuntu agent owner. Jenkins inbound secrets are deterministic for a node name on a controller. Reconnecting an unchanged name retains its secret.

1. Check for existing jobs tied to the former **node name** and record the node's labels, remote FS, executor count, launch transport and service user privately. Temporarily take the exposed node offline and drain or safely stop its active work. Stop its launcher, disconnect it, and retire/delete its old identity with admin approval.
2. Create an inbound agent with a fresh, unique node name. Preserve the approved `rootless-docker` label, workspace/service setup and existing JNLP or WebSocket transport. Avoid a name ever used on this controller. Update the service with the trusted controller's agent JAR and its new launch target. Use Remoting's `-secret @/private/path` and an owner-readable-only file, with restricted access to the service configuration.
3. Verify that only the replacement connects, the original identity remains retired, and the new Linux agent can run the rootless preflight below. Remove superseded secret material from launch scripts or service files via the agent owner. Keep the new token out of command-line arguments, tickets and console logs. [Jenkins Remoting inbound agent documentation](https://github.com/jenkinsci/remoting/blob/master/docs/inbound-agent.md)

## Agent preflight and launch

Run this as the actual Jenkins agent OS user, with the same service environment. Check the host and Docker server architecture are compatible with the target VM. Inspect disk space without pruning shared caches.

```bash
id -un
uname -m
command -v git docker ssh scp
git --version
docker version
docker compose version
docker buildx version
docker context show
docker info --format '{{.OSType}}/{{.Architecture}} {{json .SecurityOptions}}'
df -h .
(
  set -eu
  test -z "${DOCKER_CONTEXT:-}" || { echo 'Check DOCKER_CONTEXT with the agent owner'; exit 1; }
  export DOCKER_HOST="$(docker context inspect --format '{{.Endpoints.docker.Host}}')"
  export DOCKER_CONFIG="$(mktemp -d)"
  trap 'rmdir "$DOCKER_CONFIG"' EXIT
  docker info --format '{{json .SecurityOptions}}' | grep -q rootless
  docker buildx version
)
```

The last block mimics CI's temporary Docker config with read-only commands. If Buildx is missing there, the agent owner should arrange system-wide plugin discovery or a compatible service configuration. If the inspected context endpoint differs from the rootless endpoint used during normal builds, correct the agent's context setup with the owner. Verify outbound access to GitHub, npm, Docker Hub, and Trivy's vulnerability DB, and space for Docker layers plus both `docker save` archives. A workstation Docker Desktop build gives no assurance about the Ubuntu service's rootless setup.

Use the **Build Now** button on CI after approval. Follow Console Output. Once green, open the build's **Artifacts → release.json**. Confirm the expected full SHA, build number string and tag `split-ci-N-SHA12`. Confirm both exact `city2484/centrallog-*` repository names, a `sha256:` plus 64 lowercase hex characters for each digest, and the timestamp. Jenkins archives and fingerprints this file after both pushes and digest lookups. CD waits for that selected build to report SUCCESS, copies that build's artifact by number and resolves two immutable repository@digest references. CI does not call CD.

The intended deployment host comes from the hard-coded `AZURE_HOST='172.198.74.235'` and `APP_DIR='/opt/centrallog'`. There is no host override parameter. Confirm both with the infrastructure owner, including Ubuntu/amd64, source egress CIDR, verified host key, usable Docker/Compose and `flock`, free port 80, disk capacity, registry pull access and approved account provisioning. The example Terraform inputs restrict ports 22 and 80 to `192.248.50.253/32`. The HTTP variable defaults to open if the override is omitted. The owner must confirm effective NSG settings. The current public Docker Hub repositories permit anonymous pulls, subject to availability and rate limits. If their visibility changes, arrange a separate read-only pull identity on the VM with its owner. CD does not pass the push token.

After teammate and deployment approval, open **CentralLog-CD → Build with Parameters**, enter the exact CI build number and start it once. The success evidence is a green CD run with `deployment-result.txt` and `release.json`, plus owner-confirmed VM readiness at `/` and `/api/ready`. Use synthetic data for an approved restricted demo. Public use with real credentials/logs needs HTTPS and resolution of the viewer-registration policy.

## Optional authenticated API

Run the included helper from the repository root on the university machine. Use an existing authorized Jenkins API token via the hidden curl prompt. Use HTTPS or an approved trusted localhost tunnel, and keep certificate verification enabled. The script does not change job configurations. Use UI to verify SCM script paths and the source allowlist. The plugins endpoint may return 403 for a normal operator. Use the UI or ask the admin rather than changing privileges for this script.

```bash
# In the existing university checkout, or clone if it is absent:
# git clone --single-branch --branch windows-finalization https://github.com/Devops-Log/log-aggregation-analysis.git
git status --short --branch
git rev-parse HEAD
git ls-remote origin refs/heads/windows-finalization
# Confirm both SHAs match and the checkout is the reviewed branch revision.

export JENKINS_URL='http://localhost:8080'
export JENKINS_USER='YOUR_JENKINS_USERNAME'
api=docs/ci-cd-handoff/jenkins-api.sh
bash "$api" jobs
bash "$api" verify-config
bash "$api" plugins
bash "$api" lint

# Only once, after publishing is approved and the UI configuration checks pass:
bash "$api" trigger-ci --approved-publish

# Substitute actual numbers from the response Location/queue/build page:
bash "$api" queue QUEUE_ID
bash "$api" build CI CI_BUILD_NUMBER
bash "$api" release CI_BUILD_NUMBER

# Only after the CI build reports SUCCESS and the Azure owner authorizes deployment:
bash "$api" trigger-cd CI_BUILD_NUMBER --approved-deploy
bash "$api" queue QUEUE_ID
bash "$api" build CD CD_BUILD_NUMBER
```

The optional `verify-config` needs Python 3 and permission to read both job configurations. It prints only the check labels and status. Use the UI if the controller's XML structure differs or the request is denied. The trigger commands return a queue Location on HTTP 201. Never retry a failed POST blindly. Check Build Queue and job history first. Use the UI's Console Output for progress and avoid sharing raw secret-adjacent logs. The linter validates the reviewed Git blobs and requires an explicit success response. API-token authenticated POSTs are exempt from a CSRF crumb. [Jenkins remote API](https://www.jenkins.io/doc/book/using/remote-access-api/) · [Jenkins Declarative linter](https://www.jenkins.io/doc/book/pipeline/development/)

## Common failures and remaining defects

| Symptom | Action |
| --- | --- |
| Agent offline / waiting for executor | Check new node is connected, label is exact, service user has Docker access, and a trusted executor is free. Ask the node owner where needed. |
| Unknown step / rejected option | Confirm the exact plugin is active and core-compatible, then rerun controller lint. Use the controller's Snippet Generator for argument compatibility. |
| npm or Trivy fails | Identify test/lint errors, vulnerability IDs, registry rate limits, Trivy DB download, or missing expected report coverage. Keep gates intact. The scan uses sequential commands under `set -e`, so backend failure can stop frontend scanning. Inspect the failing scan locally on the agent with approved access. CI archives infrastructure scan reports and exact image references. Successful releases also archive release.json. |
| Push denied or digest unavailable | Check the approved account has push access to both repositories, and check Buildx under fresh Docker config. One image may already have been pushed on a partial failure. Select only an entirely successful CI artifact. |
| Build not found / unable to copy | Verify root job names, the positive build number, result, effective CD Job/Read, source allowlist and artifact retention. If Copy Artifact permits CI but access still fails at waitForBuild, inspect the build authorization rather than changing Copy Artifact security mode. |
| SSH permission/host-key failure | Check trusted host key, exact host, deploy username/key and owner-confirmed NSG/source IP. Do not disable strict checking. |
| Changed environment files | CD compares the supplied secret files with deployed configuration. Coordinate planned credential changes with the owner. Preserve the volume and existing files. |
| First deployment readiness fails | No previous release exists. Containers may remain without a saved release; the next run can refuse inconsistent state. Get the owner to inspect the stack and reconcile deliberately. |
| Upgrade or receipt fails | Check saved digest state, readiness and backup/rollback output with the owner before retrying. Final SCP/SSH or archive errors can leave a live deployment despite a failed Jenkins result. Retain the previous images and database volume. |

- Use fresh builds. Both pipelines omit `disableRestartFromStage()`. A CD restart at Deploy can skip selection and consume stale workspace release files. Treat this as a follow-up hardening change for approved SCM review.
- Deployment saves the image references atomically, then promotes four deployment files with a separate multi-file move. Failure in promotion can leave mismatched state. The upgrade path attempts rollback on Compose/readiness/save failures. The final deployment outcome and backup restoration still require owner-side verification.
- Digest resolution reads unique but mutable release tags after the pushes. The digests are immutable once recorded. CI fingerprints are not cryptographic signatures or provenance attestations. The MongoDB `mongo:7` tag is outside both application-image scans. CI archives infrastructure reports and release metadata. Application scan tarballs remain in the workspace. Review space and retention before repeat runs.

## Historical preparation checks

- Clean isolated checkout of the requested commit, Git diff whitespace check, Groovy AST parsing for both Jenkinsfiles, Bash syntax for all 18 embedded shell steps, and Compose service/config validation with dummy digest values and env resolution skipped. Controller-side Declarative validation remains pending.
- Three release tests passed. The mocked Bash deployment checks passed for first installation, changed configuration, missing MongoDB, backup failure, rollback and concurrent deployment rejection. The mocked checks never start containers or contact Azure.
- Both configured Docker Hub repositories returned public metadata. The four pinned Node, Trivy, Alpine and Nginx digests resolved with Linux/amd64 support. Subsequent publication succeeded for all three custom infrastructure images and their registry-pull gate passed. The university agent's actual network still requires verification.
- Reused the previous backend/frontend builds, tests, lint, audits and image scan results recorded in `docs/DEPLOYMENT.md`. The new CI release will refresh all gates against its actual build inputs.
- Fresh lockfile-only registry audits stayed below the HIGH threshold. Backend reported one moderate transitive `semver` finding (GHSA-rfgr-cjwv-66j6), and frontend reported zero. The previous zero-backend audit was a historical result.
- The optional API helper passed Bash syntax checks and mocked job configuration, linter, queue and trigger-guard checks. Its responses still need verification against the university controller.
- The editable diagram and SVG document the implemented flow. The diagram shows the intended flow. Live CI/CD execution still needs verification on the university controller.

## Latest live configuration handoff

The operator updated `/opt/centrallog/backend/.env.local` and recreated the backend at the existing application digest. Read-only external checks confirmed readiness HTTP 200 with the database connected, and login preflight HTTP 204 allowing `http://centrallog.indiasouthcentral.cloudapp.azure.com`. This verifies CORS and readiness only; it does not verify credentials or a successful login.

Before the next CD run, the Jenkins credential owner must synchronize the entire `azure-backend-env` Secret file with the current protected VM environment file, preserving every secret and setting. Its current `CORS_ORIGIN` must be `http://centrallog.indiasouthcentral.cloudapp.azure.com`. Transfer the file only through approved protected channels; never paste it into console output, Git, or tickets. CD intentionally refuses mismatched environment files. When HTTPS is activated, coordinate the origin change in both locations.

The personal laptop cannot resolve `cct156`. Jenkins is available at `http://localhost:8080` on that university machine. Authorized VPN/internal hostname resolution and SSH access, or approved remote desktop access, are required from outside the university. `192.248.50.253` is not confirmed as an inbound SSH endpoint for this PC.

Remaining external work: reconcile that Jenkins credential, rotate the exposed inbound agent identity, validate installed plugins/permissions and rootless agent, run fresh CI, and run CD only with the approved successful release. The Azure owner has confirmed the certificate and restricted NSG rule, and the operator successfully pulled the pinned Caddy image. HTTPS activation, production administrator verification, external alert destinations, encrypted off-VM backups, and live backup/restore/rollback validation remain with the corresponding owners. No successful Jenkins run or live deployment of the new infrastructure images is asserted by the local checks.

After HTTPS activation, run `node scripts/verify-https.mjs` from an approved client network. It checks trusted TLS, the HTTP redirect, readiness, login preflight and metrics access restrictions. It exits with a failure status if any check fails. Account login and interactive log workflows require a separate authenticated browser check.

The HTTPS configuration files and readiness script were installed on the VM and compared with the transferred content. Caddy configuration validation passed. Certificate and private key contents were preserved. Previous configuration is backed up under /opt/centrallog/.https-config-backup.ianhDv7a. Activation remains pending coordinated Jenkins branch and credential confirmation.

The infrastructure security stage now authenticates to dhi.io and Docker Hub using docker-hub-creds with temporary credential storage. Confirm that credential contains a working token with DHI access before running CI.
