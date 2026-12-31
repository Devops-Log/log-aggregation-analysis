# Infrastructure security rebuilds

**Validation status:** Grafana passed its local vulnerability gate and authenticated runtime check with unsigned plugins disabled. The complete six-image Compose scan passed with zero HIGH and zero CRITICAL findings. The three custom images are published at the exact Compose digests. The `--pull` registry gate passed for all six images on 2026-12-30.

The six Compose references are pinned to the locally tested images. Caddy, Node Exporter and Blackbox Exporter use Docker Hardened Images. Prometheus, Grafana and cAdvisor use project-maintained security builds. Those three images are published on Docker Hub at the pinned digests. A real Jenkins run remains pending. No Azure changes have been made.

## Changes

- Prometheus retains LTS 3.13.7 and its official web UI. The source commit and UI archive checksum are pinned. Go 1.27.5 and checked-in Go dependency locks replace vulnerable standard-library, networking and YAML dependencies.
- cAdvisor retains 0.62.0 with Go 1.27.5 and locked patched dependencies. Its static runtime supports the configured CPU/memory collectors. Optional hardware performance/PMEM collectors requiring native libraries are not included. No Docker socket or privileged mode is required by the configured raw cgroup collector.
- Grafana's candidate uses maintained 13.1.13, whose Prometheus datasource is built in. Its main executable is rebuilt from a pinned upstream source commit with Go 1.27.5, removing the unused Tempo backend providers. The reviewed patch removes actual code paths, not dependency metadata. Frontend assets come from the matching hardened distribution; the Wolfi runtime supplies patched glibc. Tempo tracing is unavailable in this image.
- Unsigned plugins remain disabled. The candidate must pass authenticated Prometheus datasource and dashboard checks with that setting before acceptance.
- Caddy, Prometheus and Grafana run as UID/GID 65532. Certificate and existing data-volume ownership require attention before migrating from the former images.

## Rebuild locally

Run from the repository root. Docker BuildKit and network access to GitHub, the Go module proxy, Docker Hub, dhi.io and apk.cgr.dev are required. These commands build local images only:

```powershell
docker build --platform linux/amd64 -t city2484/centrallog-prometheus:3.13.7-security1 infrastructure/prometheus
docker build --platform linux/amd64 -t city2484/centrallog-grafana:13.1.13-security1 infrastructure/grafana
docker build --platform linux/amd64 -t city2484/centrallog-cadvisor:0.62.0-security1 infrastructure/cadvisor
```

A rebuild can produce a different manifest digest. Record `docker image inspect --format '{{json .RepoDigests}}' IMAGE`, update the matching Compose reference, and rescan before use. Do not relabel dependency versions or remove package/build metadata. Updating a Go dependency requires regenerating its lockfiles, reviewing the diff, rebuilding, and running both security and runtime checks.

In Git Bash or Linux Bash:

```bash
bash scripts/tests/infrastructure-scan.sh
bash scripts/scan-infrastructure.sh --local
```

`--local` scans the exact digest already in Docker, without pulling unpublished images. It retains all security checks. CI explicitly uses `--pull` and therefore fails if a pinned image is unavailable. Neither mode pushes images.

The gate scans OS and libraries with `--detection-priority comprehensive`, `--severity HIGH,CRITICAL`, and `--exit-code 1`. Comprehensive mode retains upstream Go dependency analysis for binaries owned by OS packages. No VEX suppression, ignore-unfixed option, exception list or severity reduction is used. All six images must contain Go scan results; the four distro-based images must also contain OS results. Prometheus and cAdvisor are static scratch images with no OS package manager.

## Publication after approval

The existing namespace in the application pipeline is `city2484`. Review access and repository visibility with its owner. The approved images have been published. For a future rebuild and approved republication, push the already-tested local images without rebuilding between review and publication:

```powershell
docker push city2484/centrallog-prometheus:3.13.7-security1
docker push city2484/centrallog-grafana:13.1.13-security1
docker push city2484/centrallog-cadvisor:0.62.0-security1
```

Verify each remote manifest digest matches its Compose reference:

```powershell
docker buildx imagetools inspect city2484/centrallog-prometheus:3.13.7-security1 --format '{{.Manifest.Digest}}'
docker buildx imagetools inspect city2484/centrallog-grafana:13.1.13-security1 --format '{{.Manifest.Digest}}'
docker buildx imagetools inspect city2484/centrallog-cadvisor:0.62.0-security1 --format '{{.Manifest.Digest}}'
```

Then run `bash scripts/scan-infrastructure.sh --pull` and the approved CI build. Earlier anonymous pulls succeeded, but the VM subsequently required authenticated DHI access. CI now logs in to dhi.io and Docker Hub through the existing docker-hub-creds binding in a disposable Docker configuration. The token must be valid for DHI access as well as application publishing. VM authentication was verified by the operator. Private project repositories require read access on the Jenkins agent and deployment host; do not copy a CI write token onto the VM.

## Runtime checks and migration

Local checks cover trusted test TLS, redirects, forwarded-header protection, metrics denial at the edge, Prometheus configuration/rules, authenticated backend scraping, Blackbox readiness, Grafana authentication/provisioning and its live Prometheus datasource, host metrics, and cAdvisor per-container CPU/memory counters. The initial cAdvisor polling checks timed out; a subsequent diagnostic confirmed per-container counters after discovery. Allow several collection intervals and verify actual series on the target host. This is not evidence of an Azure deployment.

Follow `docs/DEPLOYMENT.md` for certificate permissions and activation. Grafana uses the native file provider: `GF_SECURITY_ADMIN_PASSWORD: '$$__file{/run/secrets/grafana-admin-password}'` in Compose. The doubled dollar escapes Compose interpolation; the container receives a single dollar. Existing Grafana admin passwords are stored in its database and are not reset by changing this variable.

For pre-existing Prometheus/Grafana/Caddy data volumes, stop the affected service, take a protected backup, and have the operator migrate ownership to 65532:65532 before restarting. Do not recursively change ownership on a guessed volume or host path, and do not delete volumes. New empty volumes are initialized from the image's ownership. Keep MongoDB data and application image digests unchanged during this infrastructure migration.

Do not attach a database created by Grafana 13.4 to Grafana 13.1. Compose selects the new `centrallog-grafana-13-1-data` volume for this candidate, preserving the existing volume. Export and review dashboards and provisioning separately if migrating an existing installation.
