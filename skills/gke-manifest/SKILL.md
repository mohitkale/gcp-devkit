---
name: gke-manifest
description: Generate GKE-tailored Kubernetes manifests that use Workload Identity, health checks, and Gateway or Ingress with Google-managed certificates. Use when the user asks to deploy to GKE, set up Workload Identity for a workload, expose a service through a Google-managed certificate, or configure health checks and CDN through BackendConfig.
license: MIT
allowed-tools: Read Write Edit Glob
---

# Generate GKE manifests

Write GKE-flavored Kubernetes YAML that uses GCP features: Workload Identity for GCP API auth, BackendConfig for the GCLB health check and CDN, and ManagedCertificate for TLS.

## Inputs

The user describes the workload. Examples:

- `api behind managed cert at api.example.com, replicas 3, needs Firestore read`
- `worker that reads from Pub/Sub subscription orders-worker`
- `internal service for other clusters`

If inputs are missing, ask:

- Image and tag.
- Hostname for the Ingress, or confirm the workload is cluster-internal.
- Whether the workload needs to call GCP APIs, and if so which ones. This drives Workload Identity.
- Whether the cluster uses Gateway or Ingress. For a new setup, suggest Gateway, which Google recommends moving to over time.
- Namespace. Default to `default` only for examples, otherwise ask.

## Required characteristics

1. **Workload Identity**: grant IAM roles straight to the Kubernetes ServiceAccount with its `principal://` identifier. This is the setup Google recommends, and it needs no GCP service account or annotation. Link a GCP service account instead only when an API does not support direct access, or when the project already works that way.
2. **BackendConfig**: with Ingress, every Service fronted by GCLB has a matching BackendConfig. Wire it with the Service annotation `cloud.google.com/backend-config: '{"default":"<name>"}'`.
3. **ManagedCertificate**: with Ingress, TLS is provided by a `ManagedCertificate` CR. The Ingress references it via the annotation `networking.gke.io/managed-certificates`.
4. **Pinned image tag**. Never `latest`.
5. **Resource requests and limits** on every container.
6. **Readiness and liveness probes** that match the BackendConfig health check path when the workload is behind GCLB.
7. **Security context**: `runAsNonRoot: true`, a specific `runAsUser`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, and `readOnlyRootFilesystem: true` when the app allows it.
8. **Common labels**: `app.kubernetes.io/name` and `app.kubernetes.io/instance` on every object.

## Output steps

1. State the files and their target paths.
2. Write each manifest as its own file under `k8s/` (or the existing layout).
3. Print the kubectl commands to apply and verify.
4. Print the one-time `gcloud` commands that grant IAM roles to the workload.

## Examples

Read only the file you need, and follow it closely.

| File | Read it for |
| --- | --- |
| [references/ingress-api.md](references/ingress-api.md) | A public API behind Ingress, with IAM setup and every manifest |
| [references/gateway.md](references/gateway.md) | A public API behind Gateway. It reuses the Deployment and Service from `ingress-api.md` |
| [references/internal-service.md](references/internal-service.md) | A Service that only the cluster or network can reach |

## Common pitfalls

- On a Standard cluster, Workload Identity must be enabled (`--workload-pool=<project>.svc.id.goog` on the cluster, `--workload-metadata=GKE_METADATA` on the node pool). Without both, pods fall back to the node service account.
- The ManagedCertificate status is separate from Ingress status. Check both.
- The Service must have `type: ClusterIP` or `NodePort` for GCLB. `LoadBalancer` creates a Network LB, not an HTTP LB.
- `cloud.google.com/neg: '{"ingress": true}'` on the Service is required for container-native load balancing. Without it, GCLB routes to node IPs and health checks can be misleading.

## Do not

- Do not set `runAsUser: 0` or leave `runAsNonRoot` unset.
- Do not use `latest` for the image tag.
- Do not use Kubernetes Secrets in plain text for GCP credentials. Use Workload Identity instead.
- Do not annotate the default namespace ServiceAccount with `iam.gke.io/gcp-service-account`. Create a dedicated KSA per workload.
