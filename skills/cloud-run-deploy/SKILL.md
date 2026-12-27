---
name: cloud-run-deploy
description: Scaffold everything needed to deploy a service to Cloud Run. Use when the user asks to deploy an app to Cloud Run, containerize for Cloud Run, or wants a production-ready service.yaml with concurrency, min and max instances, CPU limits, and a dedicated service account.
license: MIT
allowed-tools: Read Write Edit Glob
---

# Scaffold a Cloud Run deployment

Generate a Cloud Run `service.yaml`, a production-ready `Dockerfile`, and the exact `gcloud` command to deploy them.

## Inputs

The user describes the app and the target. Examples:

- `node api in us-central1`
- `python fastapi in europe-west1`
- `go worker, internal only`

If the language or region is missing, ask for:

- Language and framework.
- Region. Default to `us-central1` if the user has no preference.
- Expected request concurrency per instance (default 80).
- Whether the service must be reachable from the public internet or internal only.
- The name of the runtime service account, or confirm you should create one.

## Detection (when the user names no language)

Look for `package.json` (Node.js), `requirements.txt` or `pyproject.toml` (Python), `go.mod` (Go), and `pom.xml` or `build.gradle` (Java) in the project root. If multiple are present, ask which to target.

## Required output

Every deployment must include:

1. **`Dockerfile`**: multi-stage, pinned base images, non-root user, binds to `0.0.0.0:$PORT`.
2. **`service.yaml`**: a Cloud Run v1 Knative-style manifest. Includes CPU and memory limits, `containerConcurrency`, `minScale`, `maxScale`, a dedicated service account, and a startup probe.
3. **Deploy command**: a `gcloud run services replace` call that applies the manifest, plus a separate `gcloud run services add-iam-policy-binding` if public access is needed.
4. **A short note on first-time setup**: the service account to create, the APIs to enable, and the Artifact Registry repo to create.

Image tags must be immutable (a specific version or a digest). Never `latest`.

## Output steps

1. State the files you will write.
2. Write the `Dockerfile` and the `service.yaml`.
3. Print the one-time setup commands.
4. Print the deploy command.
5. Print the verification commands.

## Examples

Read this before you write the files, and adapt it to the user's language.

| File | Read it for |
| --- | --- |
| [references/node-api.md](references/node-api.md) | The full Dockerfile, `service.yaml`, setup, deploy, and check commands |

## Notes on the manifest

- `containerConcurrency: 80` is Cloud Run's default. Lower it for CPU-bound workloads. Raise it for I/O-bound workloads that spend most of their time waiting.
- `run.googleapis.com/minScale` and `maxScale` sit on the service, not the revision template, so the limits cover all revisions together and you can change them without a new revision. Use the `autoscaling.knative.dev/` versions in the template only when one revision needs its own limits.
- `minScale: "1"` keeps one instance warm. Remove or set to `"0"` for low-traffic services to save money.
- `cpu-throttling: "false"` keeps CPU allocated between requests. Needed for background tasks and long-lived connections.
- `startup-cpu-boost: "true"` gives extra CPU during startup. Helps with cold start latency.
- `timeoutSeconds: 60` is conservative. Raise up to 3600 for long-running requests.

## Do not

- Do not deploy to Cloud Run from this skill. The user runs the deploy command.
- Do not write `PROJECT_ID` as a placeholder that looks like a real value. Either substitute the real project id the user gives you, or keep it as the literal token `PROJECT_ID` and tell the user to replace it.
- Do not use `gcloud run deploy` with `--source` in the generated command. The manifest approach is reproducible and checks into git.
- Do not grant `allUsers` invoker access on services that were not requested to be public.
- Do not use `latest` for the container image tag.
