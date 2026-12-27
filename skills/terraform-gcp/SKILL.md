---
name: terraform-gcp
description: Generate idiomatic Terraform for common GCP resources. Use when the user asks to write Terraform for a Cloud Run service, a GCS bucket with lifecycle rules, a Cloud SQL instance, a Pub/Sub topic and subscription, an Artifact Registry repository, or a service account with least privilege. Produces modular HCL that fits existing project layout when present.
license: MIT
allowed-tools: Read Write Edit Glob
---

# Generate Terraform for GCP

Write clean, idiomatic Terraform for GCP resources that follows best practices: pinned provider versions, explicit regions, least-privilege IAM, and variables for anything that changes between environments.

## Inputs

The user describes what to create. Examples:

- `cloud run service named api in us-central1`
- `regional GCS bucket with 30 day lifecycle to Nearline`
- `cloud sql postgres 18 with private IP`
- `pubsub topic orders with subscription for worker`
- `artifact registry docker repo in us-central1`
- `service account for cloud run to read secrets and write logs`

If the description is vague, ask:

- Region. Default to `us-central1` if none given.
- Project id. Default to `var.project_id`.
- Environment (dev, staging, prod) if the answer affects sizing.

## Required characteristics

Every HCL file you produce must follow these rules:

1. **Provider version pinned**: `hashicorp/google` pinned to `~> 8.12` in `versions.tf` for a new project. Never unpinned. In an existing project, keep the current major version unless the user asks to upgrade, and point them to the provider's upgrade guide for each major version in between.
2. **Terraform version pinned**: `required_version = ">= 1.5.0"`.
3. **Inputs as variables**: project, region, and any name prefix are variables with types and defaults where reasonable.
4. **Outputs for consumers**: emit resource ids, URLs, or names that other modules will need.
5. **Labels**: set `labels` on every labelable resource with at least `environment`, `owner`, and `managed-by = "terraform"`.
6. **IAM**: use `google_*_iam_member` for additive bindings. Never use `google_*_iam_policy` on a shared resource, since it is authoritative and overwrites all other bindings.
7. **Encryption and networking defaults**: private by default. Public access is opt-in with a clearly named variable.
8. **No hardcoded project ids or secrets**. Secrets go through Secret Manager and are referenced by name.

## File layout

When the project already has Terraform:

1. Match the existing structure. If there is a `modules/` directory, add a new module under it. If files are grouped by resource type (for example `cloud_run.tf`, `pubsub.tf`), follow that pattern.
2. Extend the existing `variables.tf` and `outputs.tf` rather than creating new ones.

When there is no existing Terraform:

```
<project>/
  versions.tf
  providers.tf
  variables.tf
  outputs.tf
  main.tf
```

## Output steps

1. State the files you will write before writing them.
2. Write each file.
3. Show the commands to validate locally:

```bash
terraform fmt -recursive
terraform init -backend=false
terraform validate
```

## Examples

Read only the file you need, and follow it closely.

| File | Read it for |
| --- | --- |
| [references/versions-and-providers.md](references/versions-and-providers.md) | `versions.tf`, `providers.tf`, and shared variables. Start here in a new project |
| [references/cloud-run.md](references/cloud-run.md) | Cloud Run |
| [references/storage-bucket.md](references/storage-bucket.md) | Cloud Storage |
| [references/cloud-sql.md](references/cloud-sql.md) | Cloud SQL |
| [references/pubsub.md](references/pubsub.md) | Pub/Sub |
| [references/artifact-registry.md](references/artifact-registry.md) | Artifact Registry |
| [references/service-account.md](references/service-account.md) | Service accounts and IAM |

## Do not

- Do not use `*_iam_policy` resources on shared projects, buckets, or topics. They overwrite all other bindings.
- Do not grant `roles/owner`, `roles/editor`, or `roles/iam.serviceAccountUser` at the project level on runtime service accounts.
- Do not set `force_destroy = true` on production GCS buckets.
- Do not leave `deletion_protection = false` on production Cloud SQL instances.
- Do not pin the provider to `latest` or leave it unpinned.
- Do not write secret values into Terraform. Use `google_secret_manager_secret_version` and reference the secret name.
