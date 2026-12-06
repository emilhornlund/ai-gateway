# Private container deployment

Build for Linux amd64 with `docker build --platform linux/amd64 -t ai-gateway:local .`, then run `scripts/container-smoke.sh ai-gateway:local`. With rootless Podman build using `podman build --format docker --platform linux/amd64 -t ai-gateway:local .` to preserve the image health check, then use `CONTAINER_ENGINE=podman scripts/container-smoke.sh ai-gateway:local`. The smoke runs without external networking, published ports or credentials and verifies private routes, process identity and exit status.

The repository includes a [Compose example](../../infra/ai-gateway/compose.yaml) for Portainer on the operator's NUC. Supply an existing private core-network, a protected .env.runtime and a released GATEWAY_TAG such as sha- followed by the full commit hash. The service listens at http://ai-gateway:8080 within that network. GATEWAY_BIND defaults to 127.0.0.1 locally and 0.0.0.0 in the image; these are its only supported values. Keep the network private. The example uses 768 MiB RAM, 128 processes, two CPUs, 128 MiB scratch, init, no host ports, a read-only root and a dedicated credential volume. Two shared slots allow simultaneous Codex or paid API calls. Set `active` to 1 if concurrent Codex workers exceed available memory.

Verify the credential directory is owned by UID 1000 with mode 0700 before login. Use `docker compose exec --user node -e CODEX_HOME=/var/lib/ai-gateway/codex ai-gateway node node_modules/@openai/codex/bin/codex.js login --device-auth` for interactive operator login. Substitute `login status` or `logout` when required. Never share the credential volume between replicas or expose it in logs or backups without encryption.

## Dependency maintenance

Dependabot checks npm packages, GitHub Actions and the Docker base image weekly. Minor and patch version updates are grouped per ecosystem after a seven-day cooldown. Security updates use their own groups. Enable Dependabot alerts and security updates in repository settings to receive security PRs.

Keep the root pnpm lockfile in single-document form so GitHub can index its dependency graph. When changing pnpm, update both its package manager pin and its engine requirement. CI and Docker install the version from the package manager pin. For Node updates, keep the Docker image, runtime engine, development setup and Node type definitions on the same supported major.

## CI and releases

Pull requests targeting main and pushes to main run the read-only **Check** workflow. It runs the repository gates and builds and smoke-tests the Linux amd64 production image. If branch protection previously required the separate Container job, select the Check workflow’s `verify` job as the required check.

To prepare a release on main, run `pnpm run version:bump patch`. Use `minor` or `major` for a larger increment. The command requires a clean tracked `package.json` and creates a local commit containing only the version bump. Review and push the commit, then wait for Check to pass. In **Actions → Release → Run workflow**, select **main** and enter that exact version prefixed with `v` (for example, `0.2.0` requires `v0.2.0`). A mismatch stops the workflow before registry login or image preparation. Correct the input or commit the intended package version, then start a new dispatch. The dispatch pins the commit even if main advances. For an existing private GHCR package, grant this repository write access under the package’s **Manage Actions access** settings. Repository policies must allow the release job to create tags and releases.

The verification job builds the candidate or retrieves the existing SHA-tagged manifest, validates its source and revision, runs the shared gates, and transfers the tested image to the publishing job. Publication verifies both `sha-<full-commit>` and the version tag against the manifest digest before creating the Git tag and GitHub Release. Release notes include a digest-qualified pull reference.

If publication stops midway, rerun the original Actions run to keep the commit and version. If the two-day verification artifact has expired, rerun all jobs. Matching tags are reused. Investigate conflicting tags or release notes before choosing another version. Reserve these tags for this workflow and keep registry write access limited to trusted publishers.

For upgrade or rollback, use the digest from the desired release, recreate the private service with the existing credential volume, and verify liveness and readiness.

## Durable jobs

For local use, choose a private, persistent directory and set its absolute path as GATEWAY_JOBS_DIR in .env. The [single Compose file](../../infra/ai-gateway/compose.yaml) mounts a dedicated jobs volume. Leave `GATEWAY_JOBS_DIR` unset for synchronous-only operation. To accept async submissions too, add this line to `.env.runtime` beside the Compose file and recreate the service:

```dotenv
GATEWAY_JOBS_DIR=/var/lib/ai-gateway/jobs
```

If upgrading from `compose.jobs.yaml`, set that variable before removing the override from your Compose command. Keep the same Compose project name so the service reuses the existing jobs and credential volumes. See the [submission and polling examples](../api/README.md#async-generation).

The image provisions /var/lib/ai-gateway/jobs for UID 1000 with mode 0700. Use a single replica and a local filesystem supporting SQLite locks. Keep provider credentials in their separate volume.

Submissions reserve storage for the configured maximum output before acceptance. The default budget is 256 MiB. The database, WAL and filesystem metadata require additional free disk space. Watch the aggregate minute-level job storage logs for counts, used database bytes, reserved bytes and expired rows deleted since startup. Cleanup runs on startup and while idle. Disk full and shared queue full responses allow callers to back off; keep the same key on retry.

Queued jobs retain admission order across restart and expire 15 minutes after submission. A running job interrupted by a process crash is marked outcome_unknown. Inspect that status before deciding to spend quota on a new request. Results, terminal errors and duplicate protection expire one hour after completion. Protect volume access and any backups because prompts and outputs can be sensitive.

To roll back, first let accepted work finish and collect required results. Stop the service, unset GATEWAY_JOBS_DIR in the runtime environment, and restart on the desired image. Preserve the volume for recovery; removing it permanently loses pending work, results and duplicate protection.
