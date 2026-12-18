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

## Final deployment checklist

Local verification recorded 38 passing backend tests, 14 passing frontend tests, successful production builds, and zero vulnerabilities in both npm audits. Frontend lint retained 14 warnings and zero errors. The December 15 image scans returned zero HIGH or CRITICAL findings, with Alpine and Node package coverage for the backend and Alpine coverage for the static frontend runtime. These results are snapshots and must be refreshed by CI for each release.

The isolated registry test verified first deployment, a successful upgrade, administrator authentication, streaming, MongoDB backup creation, and restoration of one user into a separate disposable database. The failed upgrade reached the rollback path before interruption. Its final live rollback exit and post-rollback database persistence were not captured. The separate deployment regression suite passed first installation, configuration drift rejection, missing database rejection, backup failure rejection, rollback using the previous Compose file, and concurrent deployment rejection. Those regression checks substitute local commands for Docker and curl.

Three release metadata tests pass. Shell syntax checks pass for both deployment scripts and all embedded Jenkins shell blocks. Terraform formatting and validation pass. Full Jenkins declarative validation and actual CI/CD execution remain pending on Jenkins.

- Obtain group approval for the production viewer registration policy.
- Configure HTTPS before public access or transmission of real credentials and sensitive logs.
- Serialize administrator provisioning.
- Rotate the previously exposed Jenkins inbound agent secret before remote deployment.
- Configure and verify all Jenkins credentials and the Copy Artifact plugin.
- Independently verify the Azure SSH host key and SSH connectivity from the university network.
- Run and verify the new CI job, archived release metadata, and the manual CD job.
- Verify actual Azure deployment, readiness, backup, and rollback behavior.

December 18 verification refreshed both image builds and Trivy databases. Cached images initially had six HIGH BusyBox package findings each. Uncached rebuilds resolved them, and both scans exited 0 with zero HIGH or CRITICAL findings. Backend coverage included Alpine and Node packages. Frontend runtime coverage included Alpine packages. Deployment regression checks, Terraform formatting and validation passed again. Live rollback completion remains outstanding.
