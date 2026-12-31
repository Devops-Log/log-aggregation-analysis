# CentralLog deployment and operations

## Architecture

CentralLog uses a React and Vite frontend served by Nginx, an Express and TypeScript backend, and MongoDB. Nginx proxies `/api/v1/` to the backend and `/api/ready` to backend `/ready`. `/health` is backend process liveness. `/ready` requires a bounded MongoDB ping. The Azure Compose file publishes only the frontend on port 80. Backend and MongoDB remain on the Compose network. Production startup does not create demo users or logs.

The backend image runs a non-root Node process in an Alpine runtime with production dependencies and no npm or npx. The frontend image contains built static files and Nginx. Both Dockerfiles use pinned base image digests and update Alpine packages during builds. CI builds images without layer caching so security package updates are refreshed for every release. Keep base pins current through reviewed image updates.

## Independent Jenkins jobs

Create a Pipeline job named `CentralLog-CI` pointing to `Jenkinsfile.ci` on the intended branch. Keep the older Jenkins jobs unchanged during migration. The CI agent label is `rootless-docker`. The job requires rootless Docker, Compose, Buildx, and the existing `docker-hub-creds` username/password credential. It runs backend and frontend tests, compilation, lint, `npm audit --audit-level=high`, Docker builds, and pinned Trivy scans of Docker image archives. A scan failure or HIGH/CRITICAL finding stops publishing. The backend scan must contain Alpine and Node package results. The frontend runtime scan covers Alpine, while the frontend dependency audit covers packages used to build static assets.

After both images are pushed, CI queries registry manifest digests while still authenticated and archives `release.json`. The file records the full commit SHA, CI build number, release tag, repository names, immutable digests, and build timestamp. CI never deploys.

Create a separate, initially manual Pipeline job named `CentralLog-CD` for `Jenkinsfile.cd`. CD uses the Pipeline Build Step plugin's `waitForBuild` step to require a SUCCESS result for the selected build, then the Copy Artifact plugin to retrieve `release.json` by build number. Confirm these plugins and Credentials Binding with SSH Credentials are available before running CD. Configure these credential IDs before using CD.

| Credential ID | Jenkins type | Purpose |
| --- | --- | --- |
| `docker-hub-creds` | Username with password | CI image push |
| `azure-ssh-key` | SSH username with private key | CD access as `deploy` |
| `azure-known-hosts` | Secret file | Pinned Azure SSH host key |
| `azure-mongo-env` | Secret file | MongoDB environment file |
| `azure-backend-env` | Secret file | Backend production environment file |

Use a trusted deployment branch and grant the CD job permission to copy artifacts from the CI job. Enter the successful CI build number in `CI_BUILD_NUMBER`. After checkout, CD retrieves the artifact and checks that its release tag matches the selected build and the first 12 characters of the recorded commit. It validates both repository names and SHA-256 digests before binding deployment credentials. The VM needs pull access to both images. CD does not forward the CI push credential.

Confirm that `AZURE_HOST` matches the VM public IP. Provision the known-hosts file through an independently verified host fingerprint. Do not use automatic trust of `ssh-keyscan` output. CD rejects changed environment files during upgrades so existing deployment configuration is preserved. Credential rotation requires a separately planned update. The VM must be running and reachable from the university public IP before a manual deployment is attempted.

Supply `MONGO_INITDB_ROOT_USERNAME` and `MONGO_INITDB_ROOT_PASSWORD` in the MongoDB file. The backend file needs `MONGO_URI` using the Compose hostname `mongodb`, an explicit database and the appropriate authentication database, a strong random `JWT_SECRET` of at least 32 characters, and an explicit `CORS_ORIGIN` matching the browser origin. Compose sets production mode and port 5000. Keep these files out of Git.

## Azure prerequisites and deployment

Terraform describes the `centrallog-rg` resource group, a Standard_B2s Ubuntu 24.04 VM in India South Central, a static Standard public IP, SSH and HTTP limited to `192.248.50.253/32`, and denied inbound MongoDB and backend ports. Cloud-init installs Docker and Compose, creates `/opt/centrallog`, and grants the `deploy` user Docker access. Terraform state and infrastructure changes belong to the Azure team member. Do not run `apply` or `import` from this repository without their coordination.

CD uploads files over SSH into a private directory for each build with strict host-key checking. Under a deployment lock, `deploy-azure.sh` checks the environment files and validates both `repository@sha256` references. A clean installation pulls MongoDB if its image is missing. Upgrades require a matching saved release, all three containers, healthy endpoints and a successful MongoDB backup. Only backend and frontend are replaced.

The script verifies frontend `/` and backend readiness through `/api/ready`. On upgrade failure it attempts to restore the previous image references with the previous Compose file and verifies readiness again. After verification, it writes the references atomically to `.env` and promotes the staged scripts, Compose file and `release.json`. Images and MongoDB volumes are retained. If the SSH connection breaks, check for a leftover `.incoming-<build number>` directory containing sensitive files before retrying.

First deployment has no previous release to roll back to. An inconsistent mix of saved state and running containers causes the script to stop for operator review. Inspect the deployment result and readiness before treating a release as complete. Jenkins and Azure execution have not been verified locally.

The operational handover reports successful CI build #2 (`split-ci-2-5855567ce4fa`) and a healthy Azure deployment. This is historical evidence supplied by the operator; this local finalization did not connect to Azure or rerun Jenkins. The local target branch subsequently contains operations commits through `10ee0ef`; preserve those commits when reviewing the additional validation fixes.

## HTTPS edge and application release compatibility

The optional HTTPS edge uses a separate Compose project (`centrallog-edge`) with Caddy, persistent `centrallog-caddy-data` and `centrallog-caddy-config` volumes, and a host-owned configuration. Nginx continues to serve React, API traffic, readiness and streaming. The host-owned `docker-compose.https-app.yml` overlays the application Compose file. Its loopback-only port 8080 is available for local diagnostics. Dedicated `centrallog-edge` network addresses identify Caddy as the only trusted HTTP proxy. Verify that `172.30.249.0/29` does not overlap an existing Docker or host network before creating it. Keep the two configured fixed addresses synchronized if the subnet must be changed.

The default application Compose file and local development configuration retain their current HTTP behavior. On an HTTPS-enabled host, an empty `/opt/centrallog/https.enabled` marker makes `deploy-azure.sh` load the persisted overlay for both upgrade and rollback. A separate `monitoring.enabled` marker loads `docker-compose.monitoring-app.yml`. CD uploads neither overlay nor the edge configuration, which prevents application releases from replacing operator-controlled infrastructure. Both Jenkinsfiles disable stage restart so release selection and security gates run on each fresh build.

### Certificate strategy and authorization boundary

The supplied Caddyfile uses a trusted certificate supplied by the infrastructure owner. Place the full certificate chain and unencrypted private key in `https/certs/fullchain.pem` and `https/certs/privkey.pem`, with the certificate directory owned by the operator, group 65532, mode 750, and private key group 65532, mode 640. Caddy runs as UID/GID 65532; no other local user should belong to that group. These files are ignored by Git. A certificate must cover `centrallog.indiasouthcentral.cloudapp.azure.com`, be unexpired, match its private key, and chain to a CA trusted by the operator and Jenkins agent. The mounted directory allows atomic replacement of its files during renewal. The owner must renew before expiry and reload Caddy after validating the replacement. Persistent Caddy volumes support a future approved ACME configuration but do not renew externally supplied certificates automatically.

The Azure owner reports a verified Let's Encrypt certificate valid until 30 March 2027 and TCP 443 restricted to 192.248.50.253/32 and 111.223.186.4/32. The operator confirmed the certificate hostname, remaining validity, required file permissions and successful pull of the pinned Caddy image. Caddy activation is pending Jenkins coordination. Renewal is manual and remains the Azure owner's responsibility. Current IP-restricted ports 80 and 22 cannot satisfy public HTTP-01 validation. TLS-ALPN-01 also requires CA reachability. DNS-01 requires control over `_acme-challenge` records. The Azure-owned `cloudapp.azure.com` domain does not give this project DNS-01 control merely by assigning the VM DNS label. Obtain an approved trusted certificate or an owned/delegated domain with authorized validation before enabling this configuration. Do not expose ports publicly to solve issuance implicitly. An organizational private CA is usable only when its trust chain is explicitly installed on every client and verification host. No `curl --insecure` bypass is used by deployment checks.

See [Caddy's ACME challenge requirements](https://caddyserver.com/docs/automatic-https#acme-challenges). The supplied-certificate mode leaves issuance and renewal with the certificate owner until a validation method is approved.

### Authorized migration on the Azure VM

These commands are a planned production change. They have not been run against Azure. Transfer the reviewed files with strict SSH to `/opt/centrallog`, including `docker-compose.https.yml`, `docker-compose.https-app.yml`, `https/Caddyfile`, `https/nginx.conf`, and `scripts/check-readiness.sh`. Stage certificates through the owner's approved secure channel. Keep the existing image digests in `/opt/centrallog/.env`. Require Compose 2.24.4 or newer for `!override`.

Before migration, the infrastructure owner approves inbound TCP 443 from the existing approved CIDRs and verifies the full chain and DNS SAN. Record the current image references, readiness, deployment files and protected backend configuration. Create a protected snapshot without printing its contents.

```bash
cd /opt/centrallog
umask 077
snapshot=".operator-snapshots/https-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$snapshot"
cp -p backend/.env.local "$snapshot/backend.env"
cp -p .env docker-compose.azure.yml "$snapshot/"
chmod 700 .operator-snapshots "$snapshot"
sudo chgrp 65532 https/certs https/certs/privkey.pem
chmod 750 https/certs
chmod 640 https/certs/privkey.pem
docker compose version
bash /opt/centrallog/check-readiness.sh
docker network ls
ip route
openssl x509 -in https/certs/fullchain.pem -noout -checkhost centrallog.indiasouthcentral.cloudapp.azure.com
openssl x509 -in https/certs/fullchain.pem -noout -checkend 604800
docker network create --subnet 172.30.249.0/29 centrallog-edge
docker compose -p centrallog-edge -f docker-compose.https.yml run --rm --no-deps caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

Use a protected editor to change only `CORS_ORIGIN` in `backend/.env.local` to `https://centrallog.indiasouthcentral.cloudapp.azure.com`. Synchronize the exact updated file to Jenkins `azure-backend-env` through Credentials UI before future CD. Preserve `mongo.env` byte-for-byte. Normal CD still refuses environment drift. Do not deploy an old HTTP credential after this migration. For monitoring, synchronize any deliberately approved `METRICS_TOKEN_FILE` file changes with the corresponding app overlay instead of placing tokens in environment variables.

The following application recreation replaces frontend/backend with the same saved immutable images. MongoDB remains running. Run monitoring alongside this overlay if already enabled by adding `-f docker-compose.monitoring-app.yml` to application Compose commands.

```bash
docker compose -p centrallog -f docker-compose.azure.yml -f docker-compose.https-app.yml config --quiet
docker compose -p centrallog -f docker-compose.azure.yml -f docker-compose.https-app.yml up -d --no-build --pull never --no-deps --force-recreate backend frontend
docker compose -p centrallog-edge -f docker-compose.https.yml up -d
touch https.enabled
APP_DIR=/opt/centrallog bash /opt/centrallog/check-readiness.sh
curl --fail --silent --show-error --resolve centrallog.indiasouthcentral.cloudapp.azure.com:443:127.0.0.1 https://centrallog.indiasouthcentral.cloudapp.azure.com/api/ready
curl --silent --head --resolve centrallog.indiasouthcentral.cloudapp.azure.com:80:127.0.0.1 http://centrallog.indiasouthcentral.cloudapp.azure.com/
```

Verify a 308 redirect, trusted HTTPS, login, protected logs and live stream from an approved client. Confirm `/metrics` and `/api/metrics` return 404 through Caddy. Successful readiness alone does not verify these workflows. Caddy has no access log configured. Verify the private key matches the certificate with the owner's certificate tooling before start. Keep the last working certificate files protected for certificate rollback.

If migration fails, stop only the edge project (without `-v`), remove the empty `https.enabled` marker, restore `backend/.env.local` from the recorded protected snapshot, synchronize Jenkins's credential to that same file, and recreate frontend/backend from the base Compose file with the existing `.env` digests. Keep any monitoring overlay active. Validate HTTP readiness. Preserve all database and Caddy volumes. This explicitly authorized infrastructure rollback is separate from automatic application rollback. A normal application upgrade after HTTPS activation retains the HTTPS marker and edge configuration and verifies the previous application images through HTTPS during rollback.

For certificate renewal, preserve directory group 65532/mode 750 and key group 65532/mode 640. Stage and validate replacement files without logging private content, atomically replace both files within `https/certs`, then run the following. Only the edge reloads.

```bash
docker compose -p centrallog-edge -f docker-compose.https.yml exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose -p centrallog-edge -f docker-compose.https.yml exec -T caddy caddy reload --force --config /etc/caddy/Caddyfile --adapter caddyfile
APP_DIR=/opt/centrallog bash /opt/centrallog/check-readiness.sh
```

## Monitoring and observability

Monitoring runs as a separate Compose project (`centrallog-monitoring`) defined in `docker-compose.monitoring.yml` so monitoring updates, restarts, and storage stay independent of application deployments and rollbacks. Application-level Prometheus metrics are enabled opt-in via the host-owned `docker-compose.monitoring-app.yml` overlay when `/opt/centrallog/monitoring.enabled` exists.

### Components, resource bounds, and security

| Service | Pinned image | Limits | Purpose |
| --- | --- | --- | --- |
| `prometheus` | `prom/prometheus:v3.13.7` | 384 MiB / 0.35 vCPU | LTS release. Scrapes every 30 s, evaluates rules, stores TSDB (`7d` / `1GB`) in persistent volume. |
| `grafana` | `city2484/centrallog-grafana:13.1.13-security1` | 256 MiB / 0.50 vCPU | Provisioned datasource/dashboard, loopback UI (`127.0.0.1:3000:3000`), no sign-up or anonymous access. |
| `node-exporter` | `prom/node-exporter:v1.13.1` | 64 MiB / 0.10 vCPU | Azure Linux CPU, memory, root disk and network metrics. |
| `blackbox` | `prom/blackbox-exporter:v0.30.0` | 48 MiB / 0.10 vCPU | Internal HTTP probe against `http://frontend/api/ready`. |
| `cadvisor` (opt-in) | `ghcr.io/google/cadvisor:0.62.0` | 192 MiB / 0.20 vCPU | Socket-free, non-privileged raw cgroup CPU/memory collection. |

Core monitoring has configured limits totaling 752 MiB RAM / 1.05 vCPU (944 MiB / 1.25 vCPU with optional cAdvisor). Caddy 2.11.9 adds 128 MiB / 0.25 vCPU. MongoDB's 1 GiB WiredTiger cache is not a total process memory limit. Measure actual VM memory, swap and CPU credits before enabling optional cAdvisor; these limits are a budget, not evidence that production load fits a 4 GiB VM. All six infrastructure images are pinned by digest as well as version. The local security scans pass, and the three project-maintained images are published at the pinned digests. A real Jenkins run remains pending. See the security results and infrastructure rebuild instructions below.

Grafana 13 timed out during fresh startup at 0.25 vCPU in the local check. At 0.50 vCPU and the same 256 MiB limit, readiness and authenticated provisioning passed in 28 seconds. Before using these image updates with existing monitoring data, take consistent backups of both monitoring volumes while their services are stopped; Grafana major-version database migrations must not be undone by merely selecting an older image. Restore the matching backup for an approved infrastructure rollback. No existing monitoring data was migrated during local testing.

All monitoring containers drop Linux capabilities (`cap_drop: [ALL]`), set `no-new-privileges:true`, and run read-only root filesystems. Prometheus, Grafana, Blackbox and optional cAdvisor use an internal monitoring network. Prometheus and Blackbox also join `centrallog-network`; Grafana additionally uses a separate bridge for its loopback-only UI port. Node Exporter uses Linux host PID/network namespaces for accurate host counters but listens only on the private monitoring bridge gateway `172.30.248.1:9100`, not a public interface. Verify `172.30.248.0/28` does not overlap existing Docker/VNet/host routes; if changed, update both Compose IPAM/listen address and the Prometheus target. Its read-only root mount reports existing filesystems; newly mounted filesystems may require exporter recreation. Optional cAdvisor uses the host cgroup namespace. Host filesystem visibility requires trusted operators even with read-only mounts. No service explicitly mounts the Docker socket or runs privileged.

- **MongoDB monitoring evaluation**: Rather than deploying a separate `mongodb_exporter` (which would consume additional memory and require dedicated cluster/admin monitoring credentials), MongoDB availability is exported directly by the backend as `centrallog_mongodb_up` via its existing bounded ping. This avoids extra database privileges and keeps credentials centralized.
- **Application metrics security**: `backend/src/config/metrics.ts` (`prom-client`) activates only when `METRICS_TOKEN_FILE` is mounted as a Docker secret (`/run/secrets/metrics-token`). It rejects tokens shorter than 32 characters or containing whitespace at startup, verifies `Authorization: Bearer <token>` with `timingSafeEqual`, sets `Cache-Control: no-store`, and records only bounded labels (`method`, fixed route family `/api/v1/<family>/*` or `/health`/`/ready`/`unmatched`, and `status_class`). No logs, JWTs, emails, query strings, IDs, or passwords are exported. Both Nginx and Caddy return `404` for `/metrics`, `/metrics/*`, `/api/metrics`, and `/api/metrics/*`.
- **Internal readiness probe scope**: Blackbox probes `http://frontend/api/ready` internally to avoid failing on IP-restricted external NSG rules or pending TLS certificates. External HTTPS availability must be verified separately from an approved client.
- **cAdvisor tradeoff**: Without Docker socket access, cAdvisor exposes raw cgroup IDs rather than Docker container names or custom labels (and `container_label_.*` labels are dropped in Prometheus). Leave the `container-metrics` profile disabled and `monitoring/prometheus/cadvisor-targets.json` as `[]` until verified on the Azure Linux kernel/cgroup layout.
- **Alert rules**: `monitoring/prometheus/alerts.yml` defines alerts for `CentralLogUnavailable`, `CentralLogMongoDBUnavailable`, `CentralLogHostHighCPU`, `CentralLogHostHighMemory`, `CentralLogHostLowDisk`, `CentralLogHighHTTPErrorRate`, and `CentralLogMonitoringTargetUnavailable`. Active firing alerts appear in Grafana; no external notification channels or credentials are configured.

### Provisioned dashboards

Grafana provisions the `Prometheus` datasource (`uid: centrallog-prometheus`) and the **CentralLog operations** dashboard (`monitoring/grafana/dashboards/centrallog.json`) covering VM CPU, RAM, root disk, network traffic, application and MongoDB availability, monitoring target status, API request rate, p95 response latency (including SSE stream lifetime), 4xx/5xx error rates, optional cAdvisor CPU/memory, and active firing alerts.

### Activating monitoring on the Azure VM (authorized change)

Transfer `docker-compose.monitoring.yml`, `docker-compose.monitoring-app.yml`, and the `monitoring/` directory (excluding any local secrets) to `/opt/centrallog`. On Windows, `scp -r` can create config subdirectories with mode `700`; set non-secret config directories to `755` and files to `644` so non-root monitoring containers can read them (keep `monitoring/secrets` strictly `700`). Generate private secret files directly on the VM without printing their contents:

```bash
cd /opt/centrallog
find monitoring -path monitoring/secrets -prune -o -type d -exec chmod 755 {} +
find monitoring -path monitoring/secrets -prune -o -type f -exec chmod 644 {} +
umask 077
mkdir -p monitoring/secrets
chmod 700 monitoring/secrets
[ -s monitoring/secrets/metrics-token ] || openssl rand -hex 32 > monitoring/secrets/metrics-token
[ -s monitoring/secrets/grafana-admin-password ] || openssl rand -base64 24 > monitoring/secrets/grafana-admin-password
# Keep the parent directory mode 700 so unprivileged local host users cannot
# traverse into it. Docker Compose file-based secrets are bind-mounted with
# host ownership/mode, and Prometheus (UID 65532), Grafana (UID 65532), and the
# non-root backend user must be able to read their mounted secret file.
# If sudo is unavailable for exact UID ownership with 0400, set 0644 strictly
# inside the mode-700 directory:
chmod 644 monitoring/secrets/metrics-token monitoring/secrets/grafana-admin-password
```

Apply the backend overlay (include `-f docker-compose.https-app.yml` as well when `https.enabled` is present), create the marker, and start the independent monitoring stack:

First deploy a new successful CI release containing `backend/src/config/metrics.ts`; the historical build #2 does not expose these metrics. Keep the same metrics-token file when recreating services. Rotating it requires coordinated backend recreation and Prometheus restart. Grafana's administrator password file initializes a new Grafana database; changing the file does not rotate an existing account's password.

```bash
docker compose -p centrallog -f docker-compose.azure.yml -f docker-compose.monitoring-app.yml config --quiet
docker compose -p centrallog -f docker-compose.azure.yml -f docker-compose.monitoring-app.yml up -d --no-build --pull never --no-deps --force-recreate backend
touch monitoring.enabled
docker compose -p centrallog-monitoring -f docker-compose.monitoring.yml config --quiet
docker compose -p centrallog-monitoring -f docker-compose.monitoring.yml up -d
```

To enable cAdvisor later on Azure Linux, replace `monitoring/prometheus/cadvisor-targets.json` with `[{"targets":["cadvisor:8080"]}]` and start with `--profile container-metrics`.

Validate actual `container_cpu_usage_seconds_total` and `container_memory_working_set_bytes` series before enabling that target. Follow-up local checks confirmed both per-container metric families without a Docker socket or privileged mode, using the host cgroup namespace and configured 192 MiB / 0.20-vCPU limits. Early probes missed the counters during startup; allow collector discovery and several collection intervals before judging an empty dashboard. This does not validate the Azure host: keep its target list empty and profile disabled until the infrastructure owner verifies that Linux host and the image passes the security gate. API panels and error-rate alerts exclude `/health` and `/ready` so health probes cannot mask API errors.

### Accessing Grafana from Windows via SSH tunnel

Grafana listens only on VM loopback (`127.0.0.1:3000`). Open an SSH tunnel from PowerShell on Windows (enter the key passphrase securely when prompted; never paste it into chat or scripts):

```powershell
ssh -N -L 3000:127.0.0.1:3000 `
  -o BatchMode=no `
  -o IdentitiesOnly=yes `
  -o StrictHostKeyChecking=yes `
  -o UserKnownHostsFile="$HOME\.ssh\centrallog_known_hosts" `
  -i "$HOME\.ssh\centrallog_windows" `
  deploy@172.198.74.235
```

While the tunnel stays open, browse to `http://localhost:3000` and sign in as `admin` using the password stored in `/opt/centrallog/monitoring/secrets/grafana-admin-password` on the VM.

## Required Azure NSG rules

The Azure infrastructure owner manages Terraform and NSG rules. Preserve IP-restricted access unless explicitly approved otherwise.

| Port | Protocol | Direction | Access | Source | Purpose |
| --- | --- | --- | --- | --- | --- |
| `22` | TCP | Inbound | Allow | Approved operator / Jenkins CIDRs | SSH deployment and Grafana tunnel |
| `80` | TCP | Inbound | Allow | Approved client CIDRs | HTTP access / redirect to HTTPS |
| `443` | TCP | Inbound | Allowed, owner confirmed | `192.248.50.253/32`, `111.223.186.4/32` | Caddy activation pending |
| `5000` | TCP | Inbound | Deny | Any | Backend API (internal only) |
| `27017` | TCP | Inbound | Deny | Any | MongoDB (internal only) |
| `3000`, `9090`, `9100`, `9115`, `8080`, `2019` | TCP | Inbound | Do not expose | Any | Grafana, Prometheus, exporters, internal diagnostics, Caddy admin |

## Administrator and registration

Build the backend image, supply production configuration, and run `node dist/scripts/create-admin.js` with a JSON object containing name, email, and password on standard input. Keep the input out of shell history, logs, and process arguments. The command refuses existing administrators and existing email addresses. Run provisioning serially because the existence checks and account creation are separate operations. See [backend/ADMIN_PROVISIONING.md](../backend/ADMIN_PROVISIONING.md).

Public registration currently creates viewer accounts. Viewer accounts can read protected logs, so public production registration requires a group decision. A recommended policy is administrator-managed invitations or account creation with an explicit production registration gate. Backend policy and frontend sign-up behavior must change together.

## Backup, restore, and troubleshooting

`mongo-backup.sh` writes a gzip-compressed MongoDB archive under `/opt/centrallog/backups` with restrictive permissions. It verifies a nonempty, readable gzip archive before naming it complete and retains the newest seven archives by default. Backup failure blocks an upgrade. Backups on the VM disk do not provide off-VM disaster recovery. Copy verified backups to a protected external location according to the team's retention plan.

Test restoration into a separate disposable MongoDB database before relying on a backup. Verify record counts and application behavior. Never restore automatically over the live database. For a failed deployment, inspect the saved `.env`, container states, `/api/ready`, and the Jenkins deployment result. Preserve the database volume and previous image digests for recovery.

## Local release checks

From the repository root, use Node 24 and Bash on Linux to check the release handoff and deployment failure paths.

```sh
node --test scripts/tests/release.test.mjs
bash scripts/tests/deployment.sh
```

The deployment test substitutes local commands for Docker and curl in a temporary directory. It checks first installation, configuration drift, missing MongoDB, backup failure and rollback with the previous Compose file. Live Jenkins and Azure checks remain separate.

## Final deployment checklist and live verification plan

### Local verification status

Baseline verification recorded 38 passing backend unit/integration tests, 14 passing frontend tests, successful production builds, frontend lint with 14 warnings and zero errors, and passing npm audits. Image scans (December 18) with uncached rebuilds resolved prior BusyBox findings and exited 0 with zero HIGH or CRITICAL findings (Alpine + Node coverage for backend, Alpine coverage for static frontend runtime). These snapshots are refreshed by CI on every release.

Current local validation (2026-12-28, Node 24.20.0, Docker Desktop 29.8.2, Compose 5.5.1):

| Check | Actual result |
| --- | --- |
| Backend `npm test` with CI test environment | 42 tests passed in 10 files, including four metrics tests |
| Backend `npm run build` | Passed |
| Backend dependency audit after compatible `semver` 7.8.6 lockfile update | Zero reported vulnerabilities |
| `node --test scripts/tests/release.test.mjs` | Three passed |
| `bash scripts/tests/deployment.sh` in disposable Alpine with Bash/flock | Passed initial install, drift rejection, backup failure, rollback, concurrency and HTTPS/monitoring overlay checks |
| Compose validation with dummy environment fixtures | Base + both app overlays, independent edge and monitoring profile passed |
| Caddy and both Nginx configurations | Validators passed |
| Isolated Caddy + Nginx proxy with test-client-trusted disposable certificate | TLS verification, HTTP 308, SPA route, API proxy, forwarded-header spoof rejection and metrics 404 passed |
| Prometheus config and rules | Configuration valid; seven rules valid |
| Isolated actual compiled backend + disposable MongoDB | Database readiness, unauthorized metrics 401, authorized metrics 200 and MongoDB gauge passed |
| Prometheus/Blackbox/Grafana startup | Authenticated backend scrape, readiness probe, authenticated datasource and 12-panel dashboard provisioning passed |
| Node Exporter against Docker Desktop Linux VM | CPU, memory and network series present using host namespace/private bridge listener |
| Optional socket-free cAdvisor | Follow-up confirmed raw per-container CPU/memory series under the configured limits; Azure validation remains pending |

The first backend test attempt lacked the required test environment; the successful rerun used the same dummy values as CI. Windows Git Bash lacked `flock`, so deployment tests ran in Linux. The disposable certificate was trusted only by the test client, not installed system-wide. Frontend source is unchanged; historical frontend test/build/lint results are not represented as a fresh run. No application images were published and no live deployment was performed. The initial scanner download DNS failure was resolved on retry. Real VM resource measurements remain pending. The installed `prom-client` version carries an npm deprecation notice; migration to its maintained successor requires a separate compatibility review.

### Infrastructure security gate

**Current remediation review:** The Grafana 13.1.13 source rebuild passed its local zero-finding scan and authenticated dashboard check with unsigned plugins disabled. The six-image Compose scan passed with zero HIGH and zero CRITICAL findings. Publication is complete; live deployment remains pending owner execution.

`scripts/scan-infrastructure.sh` scans the exact six pinned edge/monitoring images, including optional cAdvisor. It uses the same pinned Trivy image as application CI, exports Linux/amd64 image archives, and scans OS and language packages without mounting the Docker socket. HIGH/CRITICAL findings, scanner failures, absent reports, missing Go-binary scan coverage, or missing expected OS coverage fail the gate. Comprehensive detection also scans upstream dependencies inside OS-packaged binaries. No findings are suppressed and no unfixed vulnerabilities are ignored. A 15-minute per-image timeout accommodates large image analysis; the first Grafana scan exceeded the scanner's shorter default timeout on Windows.

`Jenkinsfile.ci` runs the gate before building/publishing application images and archives JSON results plus exact image references in a directory unique to the build. The database cache is reused, while stale build reports cannot be mistaken for new results. No Jenkins jobs or live settings were changed. The new stage still requires a real Jenkins execution for controller validation.

Prerequisites are Bash, Docker CLI/daemon support for `docker image save --platform` (API 1.48 or newer), registry access and enough disk space for one image archive plus the vulnerability database. Run from the repository root in Linux Bash or Windows Git Bash:

```bash
bash scripts/tests/infrastructure-scan.sh
bash scripts/scan-infrastructure.sh --pull
```

Gate regression tests passed for successful reports, finding failures, missing/stale reports, missing language coverage, immutable scanner pinning and archive cleanup. Final local JSON evidence is retained under `.operator-snapshots/remediation-final-scan/`; these reports and caches are excluded from Git. Passing configuration/startup checks does not override a failed security gate.

All six exact Compose images passed the local HIGH/CRITICAL gate using the database updated at `2026-12-29T13:11:29Z`. The signature-enforcing Grafana 13.1.13 source rebuild also passed its live datasource/dashboard checks. The final scan of all six exact Compose references passed at `2026-12-30T01:17:47Z`. The earlier zero-finding Grafana 13.4 candidate was rejected because its Prometheus datasource required unsigned plugins. Each count is a package finding, not a count of distinct CVEs.

| Service | Before HIGH | Final HIGH | Final CRITICAL |
| --- | ---: | ---: | ---: |
| Caddy | 22 | 0 | 0 |
| Prometheus | 12 | 0 | 0 |
| Grafana 13.1.13 | 98 | 0 | 0 |
| Node Exporter | 6 | 0 | 0 |
| Blackbox Exporter | 6 | 0 | 0 |
| cAdvisor | 29 | 0 | 0 |

`summary.json` under `.operator-snapshots/remediation-final-scan/` records each exact Compose image reference, report SHA-256, scan timestamp, OS detection and Go-binary coverage. Earlier reports remain under `.operator-snapshots/infrastructure-scan/` and `.operator-snapshots/infrastructure-baseline/`. The full-coverage final scans ran against image archives with a disposable Linux-backed cache, avoiding slow Windows file mapping. No exception, VEX suppression, ignored unfixed issue or metadata removal was used.

Caddy and both exporters use patched Docker Hardened Images. Prometheus and cAdvisor are rebuilt from pinned upstream commits with patched Go toolchains/dependencies and checked-in locks. Grafana is rebuilt from a checksum-pinned upstream source archive with the unused Tempo backend removed, plus patched Go and Wolfi runtime. Prometheus dashboards remain supported. See [build recipes, publication and migration](../infrastructure/README.md).

The three `city2484/centrallog-*` infrastructure images were published to Docker Hub and their remote manifest digests match Compose. CI explicitly invokes `--pull`; the local `--pull` registry gate passed for all six images on 2026-12-30. That option changes image acquisition only, not security checks. The existing application release pipeline and metadata schema are unchanged.

Runtime checks passed trusted test TLS/redirect/header protection with non-root Caddy and restricted certificate permissions; Prometheus configuration and seven rules; authenticated backend scraping; Blackbox readiness; Grafana authenticated provisioning and its live Prometheus datasource; Node Exporter host metrics; and cAdvisor per-container CPU/memory series. Initial cAdvisor polling timed out before a follow-up diagnostic confirmed its counters. Verify discovery and collection on the Azure host before enabling the optional profile. No production service or data was modified.

### Exact operator sequence

1. Review and commit the local validation fixes, then push only with authorization. In PowerShell:

```powershell
Set-Location C:\Users\User\CentralLog-Final
git status --short --branch
git diff --check
git diff --stat
git add .gitignore Jenkinsfile.ci docker-compose.https.yml docker-compose.monitoring.yml docs/DEPLOYMENT.md infrastructure scripts/scan-infrastructure.sh scripts/tests/infrastructure-scan.sh
git diff --cached --stat
git commit -m "build(ops): gate infrastructure images and validate updated services"
git push origin windows-finalization
```

2. Confirm the published infrastructure image digests and the registry-pull gate result recorded in `infrastructure/README.md`. New vulnerabilities or unavailable images must still block CI. Use the approved trusted branch in both Jenkins jobs. Only after `CentralLog-CI` succeeds, select its build number in `CentralLog-CD`, after deployment authorization. Do not select historical build #2 for metrics activation. No new Jenkins job is needed.
3. Confirm that a fresh scan of all six exact digests passes before VM activation. Do not suppress the gate. Confirm the two reserved subnets, memory budget, approved certificate and restricted 443 rule with the infrastructure owner. Once its security prerequisites are met, monitoring can be activated independently while HTTPS certificate prerequisites are pending.
4. Package only reviewed, non-secret operations files and transfer them with strict host verification. Run from the repository root only after approval:

```powershell
New-Item -ItemType Directory -Force .operator-snapshots | Out-Null
tar -czf .operator-snapshots/operations.tgz docker-compose.https.yml docker-compose.https-app.yml docker-compose.monitoring.yml docker-compose.monitoring-app.yml https/Caddyfile https/nginx.conf monitoring/prometheus monitoring/grafana monitoring/blackbox.yml scripts/check-readiness.sh
$sshOptions = @('-o','StrictHostKeyChecking=yes','-o',"UserKnownHostsFile=$HOME\.ssh\centrallog_known_hosts",'-o','IdentitiesOnly=yes','-i',"$HOME\.ssh\centrallog_windows")
ssh @sshOptions deploy@172.198.74.235 'umask 077; mkdir /opt/centrallog/.incoming-operations'
# Stop if mkdir failed; inspect any existing staging directory before reusing it.
scp @sshOptions .operator-snapshots/operations.tgz deploy@172.198.74.235:/opt/centrallog/.incoming-operations/
ssh @sshOptions deploy@172.198.74.235
```

Enter the key passphrase only in the SSH prompt. Inside the authorized SSH session, inspect the bundle before extraction. If operations files already exist, preserve a private snapshot and review differences before replacing them:

```bash
cd /opt/centrallog
tar -tzf .incoming-operations/operations.tgz
tar -xzf .incoming-operations/operations.tgz
install -m 700 scripts/check-readiness.sh check-readiness.sh
docker compose version
ip route
docker network inspect centrallog-network
```

5. Follow **Activating monitoring on the Azure VM**, including its secret-file permissions, and verify targets through Grafana over the SSH tunnel. Keep cAdvisor disabled. Follow **Authorized migration on the Azure VM** only after the certificate and 443 prerequisites are met; it includes CORS credential synchronization, same-digest recreation, trusted health checks and infrastructure rollback. Stop Jenkins CD scheduling during either operator migration to avoid racing deployment.
6. Complete the live verification plan below. Do not simulate production failure or restore over live MongoDB without separate explicit approval. A rollback to a pre-instrumentation application image may preserve application readiness while the backend metrics target becomes unavailable; monitoring remains running and must report that condition.

### Live Azure verification plan

Execute only after explicit owner approval (do not disrupt live traffic to simulate failures without authorization):

1. **HTTPS certificate issuance and edge**: Confirm TCP 443 NSG rule for approved CIDRs, validate SAN/expiry/key match, activate `centrallog-edge` and `https.enabled`, confirm `308` redirect on port 80, trusted TLS on port 443, and `404` on `/metrics` and `/api/metrics`.
2. **Administrator provisioning / verification**: Confirm whether an authorized admin already exists; if not, run `create-admin.js` serially with stdin JSON (no shell history or logs). Confirm demo seeding remains disabled.
3. **Authentication and log workflows**: Sign in over HTTPS, verify RBAC boundaries, create/use an application key or synthetic log, confirm SSE live stream stays connected through Caddy + Nginx, and confirm `/api/ready` returns `{"status":"ready","database":"connected"}`.
4. **Prometheus targets and Grafana dashboards**: Confirm `prometheus`, `node`, `backend`, `blackbox`, and `blackbox-exporter` report `up=1` (and `cadvisor` if enabled). Open Grafana through the Windows SSH tunnel and verify all panels populate with live data and alert rules evaluate cleanly.
5. **MongoDB backup and restore verification**: Run `mongo-backup.sh`, confirm non-empty gzip integrity and restrictive permissions, and test `mongorestore` into a separate disposable MongoDB container/database (never over the live database). Verify document counts and drop only the disposable test instance.
6. **Controlled rollback and post-rollback persistence**: In a scheduled maintenance window (or staging run), verify rollback restores the previous immutable image digests while keeping `https.enabled`, `monitoring.enabled`, and MongoDB volume data intact.
7. **Final application health checks**: Confirm all application, edge, and monitoring containers are healthy, `/api/ready` returns HTTP 200, and monitoring remains running cleanly after rollback checks.

### Remaining manual actions and limitations

- The three infrastructure images are published and the registry-pull gate passed. Run the committed branch through Jenkins before activating services. Fresh vulnerability findings still block release.
- Obtain group approval for the production viewer registration policy.
- Certificate and restricted TCP 443 prerequisites are complete according to the owner and operator checks. Coordinate Caddy activation with Jenkins configuration synchronization. Arrange manual certificate renewal before 30 March 2027.
- Update `CORS_ORIGIN` in both `/opt/centrallog/backend/.env.local` and Jenkins `azure-backend-env` atomically when enabling HTTPS.
- Rotate the previously exposed Jenkins inbound agent secret before remote deployment if not already completed.
- Configure external notification routing (Alertmanager/SMTP/webhook) only after explicit approval of destination and credentials.
- Off-VM encrypted backup replication is not yet configured; `/opt/centrallog/backups` shares the VM OS disk.
- Without Docker socket access, optional cAdvisor reports raw cgroup IDs rather than Docker container names.
- Internal Blackbox probes check `http://frontend/api/ready` rather than external HTTPS reachability.
- Live Azure activation of HTTPS, monitoring, certificate renewal, and live rollback verification remain pending owner execution.

The current university execution checklist, API helper, and editable architecture diagram are available in [the CI/CD handoff](ci-cd-handoff/TOMORROW.md). It includes the live CORS credential synchronization required before CD.
