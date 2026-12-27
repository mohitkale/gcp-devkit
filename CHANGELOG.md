# Changelog

All notable changes to this plugin are documented here.

The format is based on Keep a Changelog, and this plugin uses semantic versioning.

## [1.3.0] - 2026-12-27

### Added

- The skills follow the open Agent Skills format, so Codex, Cursor, and other agents can load them. They have not been tested inside those agents. Install them with `npx skills add mohitkale/gcp-devkit`.
- A portable `plugin.json` in the root folder, next to the Claude Code one.
- `tests/skills.js` checks that each skill uses only open format fields, has no text that only works in Claude Code, and runs when its folder is copied alone.
- The README says which protections are automatic, and in which agent.

### Changed

- Two skills have clearer names, because some agents show only the name: `iam-audit` is now `gcp-iam-audit`, and `cost-check` is `gcp-cost-check`. `/gcp-devkit:iam-audit` still works and starts the renamed skill.
- Each skill holds its own files. `bin/cost-check.js` moved to `skills/gcp-cost-check/scripts/cost-check.cjs`, and the IAM role list moved into `gcp-iam-audit`.
- Long examples in `terraform-gcp`, `gke-manifest`, `cloud-run-deploy`, and `firestore-rules` moved to `references/`, so the agent reads only what it needs.
- Claude Code now asks before it runs the cost check script, because the rule that allowed it worked only inside the plugin.

## [1.2.0] - 2026-12-27

### Added

- `/gcp-devkit:cost-check` finds idle or oversized VMs, disks, IP addresses, Cloud SQL instances, Cloud Run services, and GKE clusters in one project. It shows Google's savings estimates and what to check before acting.
- `bin/cost-check.js`, the read-only script behind the skill. It only lists resources, and never turns on an API.

## [1.1.2] - 2026-12-27

### Added

- A Gateway API example for GKE, with a health check policy and a Certificate Manager certificate.
- `tests/content.js`, which fails when retired versions or commands come back into the guidance, or when the version numbers disagree.

### Changed

- Terraform examples use Google provider 8. Existing projects keep their current major version.
- GKE Workload Identity grants roles straight to the Kubernetes ServiceAccount, the setup Google recommends. Linking a GCP service account is still covered.
- Cloud Run instance limits are set on the service instead of on each revision.
- Cloud Functions guidance uses the new name, Cloud Run functions.
- The IAM role reference covers the newer basic roles and `roles/run.servicesInvoker`.
- The README leads with a three-command install.
- CI runs on Node.js 24 with current action versions.

### Fixed

- The Cloud SQL example sets `edition = "ENTERPRISE"`. Without it, `db-custom` tiers fail on Postgres 16 and later.
- The Cloud Run Terraform example sets `deletion_protection`, which is on by default since provider 6.
- `gcloud-debug` no longer suggests `--startup-cpu-boost`, which is not a gcloud flag, or says that CPU boost extends the startup time limit.
- "No available instance" is reported as HTTP 429, not 503.
- Logs for 2nd gen functions are read from `cloud_run_revision`.
- Build permission advice covers projects that use the Compute Engine default service account.
- The IAM audit example no longer grants `roles/iam.serviceAccountUser` on the whole project.
- Cloud SQL access for one instance uses an IAM condition, because Cloud SQL roles are granted on the project.
- Dockerfile examples use Node.js 24. Node.js 20 reached end of life in April 2026.
- Firestore rules tests use current package versions and install the required `firebase` package.

## [1.1.1] - 2026-07-28

### Fixed

- Restored maintainer and copyright attribution without publishing a personal email address.

## [1.1.0] - 2026-07-28

### Added

- Self-hosted Claude Code marketplace metadata for GitHub distribution.
- Docker Desktop validation coverage for both hooks, JavaScript syntax, and manifests.
- A user-focused installation and safety guide with macOS and Windows ZIP instructions.

### Changed

- Reworked the README into a product guide with workflow and validation visuals.
- Rephrased state-changing hook follow-ups so a command is never reported as successful without verification.
- IAM audit guidance now reads policy output directly and does not write an `iam-policy.json` file into the user's project.
- Migration planning now requires an explicit request, matching the documented opt-in behavior.

### Security

- Removed the personal email address from distributable metadata, privacy text, and license text.

## [1.0.1] - 2026-04-19

### Added

- `PRIVACY.md` with data-handling disclosure for marketplace submission (Claude Code, local hooks, GitHub hosting, Anthropic product terms).

## [1.0.0] - 2026-04-18

### Added

- Initial release.
- Skill `gcloud-debug`: diagnose Cloud Run, GKE, and Cloud Functions failures.
- Skill `terraform-gcp`: generate idiomatic Terraform for common GCP resources.
- Skill `iam-audit`: audit project IAM bindings for overly broad roles and stale keys.
- Skill `cloud-run-deploy`: scaffold Cloud Run service.yaml, Dockerfile, and deploy command.
- Skill `gke-manifest`: generate GKE-tailored manifests with Workload Identity and managed certs.
- Skill `firestore-rules`: generate or audit Firestore security rules.
- Agent `gcp-forensics`: specialized GCP failure diagnosis.
- Agent `terraform-author`: specialized Terraform writer for GCP.
- Command `doctor`: real toolchain check. Reports gcloud version, active account, active project and region, terraform version, and kubectl context if GKE is in use.
- Hook `session-start`: Node.js detector that inspects cwd for `.tf` files using `hashicorp/google`, `service.yaml`, `cloudbuild.yaml`, `app.yaml`, `firestore.rules`, or `.gcloudignore`. Injects a one-line context note so Claude knows which skills apply.
- Command `project`: read-only project report. Shows active account, active project and its lifecycle state, default region and zone, and all accessible projects.
- Hook `post-tool-use`: PostToolUse hook that reacts to `terraform plan/apply`, `gcloud run deploy`, `gcloud container clusters create/delete`, `gcloud projects add-iam-policy-binding`, and similar state-changing commands.
- Tests: `tests/run.js` with fixture directories that invoke the SessionStart hook against synthetic cwds and assert expected output.
- CI: `.github/workflows/validate.yml` runs required-file checks, plugin.json parse, skill/agent/command frontmatter, hook script syntax, em-dash scan, and the hook fixture tests on every push and PR.
- Reference file `reference/iam-common-roles.md`: tiered catalog of GCP predefined roles (basic roles, cross-project, service-specific admin, viewer) with risk ratings, common misuses, narrower alternatives, and a custom-role template. Read by `iam-audit` on-demand only.
- Command `full-audit`: opt-in workflow command that chains doctor, project, and iam-audit into one combined report. Read-only.
- Agent `migration-planner`: opt-in specialist for multi-step cloud-to-GCP migration planning. Maps AWS and Azure services to GCP equivalents, produces a phased plan with explicit stage boundaries, and calls out risks specific to the workload. Invoked only on explicit migration-planning requests.
