---
name: gke-manifest
description: Generate GKE-tailored Kubernetes manifests that use Workload Identity, health checks, and Gateway or Ingress with Google-managed certificates. Use when the user asks to deploy to GKE, set up Workload Identity for a workload, expose a service through a Google-managed certificate, or configure health checks and CDN through BackendConfig.
argument-hint: "<workload description>"
allowed-tools: Read Write Edit Glob
---

# Generate GKE manifests

Write GKE-flavored Kubernetes YAML that uses GCP features: Workload Identity for GCP API auth, BackendConfig for the GCLB health check and CDN, and ManagedCertificate for TLS.

## Inputs

`$ARGUMENTS` is a description of the workload. Examples:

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

## Example: HTTP API with Workload Identity, BackendConfig, and ManagedCertificate

One-time setup (run once per workload):

```bash
PROJECT_ID=my-project
NS=default
KSA=api
PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')

gcloud projects add-iam-policy-binding $PROJECT_ID \
  --role=roles/datastore.user \
  --member="principal://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$PROJECT_ID.svc.id.goog/subject/ns/$NS/sa/$KSA" \
  --condition=None
```

To link a GCP service account instead, grant the role to that account, let the Kubernetes ServiceAccount use it, and add the annotation `iam.gke.io/gcp-service-account: <gsa-email>` to the ServiceAccount:

```bash
gcloud iam service-accounts add-iam-policy-binding <gsa-email> \
  --role=roles/iam.workloadIdentityUser \
  --member="serviceAccount:$PROJECT_ID.svc.id.goog[$NS/$KSA]"
```

File `k8s/serviceaccount.yaml`:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: api
  namespace: default
  labels:
    app.kubernetes.io/name: api
    app.kubernetes.io/instance: api
```

File `k8s/deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  labels:
    app.kubernetes.io/name: api
    app.kubernetes.io/instance: api
spec:
  replicas: 3
  selector:
    matchLabels:
      app.kubernetes.io/name: api
  template:
    metadata:
      labels:
        app.kubernetes.io/name: api
        app.kubernetes.io/instance: api
    spec:
      serviceAccountName: api
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        fsGroup: 1000
      containers:
        - name: api
          image: us-central1-docker.pkg.dev/my-project/app/api:1.0.0
          ports:
            - name: http
              containerPort: 8080
          env:
            - name: GOOGLE_CLOUD_PROJECT
              value: my-project
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 512Mi
          readinessProbe:
            httpGet:
              path: /healthz
              port: http
            initialDelaySeconds: 5
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /healthz
              port: http
            initialDelaySeconds: 15
            periodSeconds: 10
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
```

File `k8s/service.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: api
  labels:
    app.kubernetes.io/name: api
    app.kubernetes.io/instance: api
  annotations:
    cloud.google.com/backend-config: '{"default":"api"}'
    cloud.google.com/neg: '{"ingress": true}'
spec:
  type: ClusterIP
  selector:
    app.kubernetes.io/name: api
  ports:
    - name: http
      port: 80
      targetPort: http
```

File `k8s/backendconfig.yaml`:

```yaml
apiVersion: cloud.google.com/v1
kind: BackendConfig
metadata:
  name: api
spec:
  timeoutSec: 60
  connectionDraining:
    drainingTimeoutSec: 60
  healthCheck:
    checkIntervalSec: 10
    timeoutSec: 5
    healthyThreshold: 1
    unhealthyThreshold: 3
    type: HTTP
    requestPath: /healthz
    port: 8080
  logging:
    enable: true
    sampleRate: 1.0
```

File `k8s/managedcertificate.yaml`:

```yaml
apiVersion: networking.gke.io/v1
kind: ManagedCertificate
metadata:
  name: api-cert
spec:
  domains:
    - api.example.com
```

File `k8s/ingress.yaml`:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: api
  annotations:
    kubernetes.io/ingress.class: "gce"
    kubernetes.io/ingress.global-static-ip-name: api-static-ip
    networking.gke.io/managed-certificates: api-cert
    networking.gke.io/v1beta1.FrontendConfig: api-frontend
spec:
  rules:
    - host: api.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: api
                port:
                  name: http
```

File `k8s/frontendconfig.yaml` (forces HTTP to HTTPS):

```yaml
apiVersion: networking.gke.io/v1beta1
kind: FrontendConfig
metadata:
  name: api-frontend
spec:
  redirectToHttps:
    enabled: true
    responseCodeName: MOVED_PERMANENTLY_DEFAULT
```

Reserve the global static IP once (outside the cluster):

```bash
gcloud compute addresses create api-static-ip --global
gcloud compute addresses describe api-static-ip --global --format='value(address)'
```

Point DNS for `api.example.com` at that IP. Certificate issuance will fail until DNS resolves.

Apply:

```bash
kubectl apply -f k8s/
kubectl rollout status deployment/api
kubectl get ingress api
kubectl describe managedcertificate api-cert
```

Certificate provisioning takes 10 to 60 minutes. The ManagedCertificate must show `status.certificateStatus: Active` before HTTPS works.

## Example: Gateway instead of Ingress

Use the same Deployment, ServiceAccount, and Service, without the two Service annotations. Skip the BackendConfig, FrontendConfig, ManagedCertificate, and Ingress. Gateway does not use them.

The cluster needs the Gateway API turned on (`--gateway-api=standard`). The certificate comes from a Certificate Manager map, named in the annotation.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: external-http
  annotations:
    networking.gke.io/certmap: api-example-com-map
spec:
  gatewayClassName: gke-l7-global-external-managed
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: api
spec:
  parentRefs:
    - name: external-http
  hostnames:
    - api.example.com
  rules:
    - backendRefs:
        - name: api
          port: 80
---
apiVersion: networking.gke.io/v1
kind: HealthCheckPolicy
metadata:
  name: api
spec:
  default:
    config:
      type: HTTP
      httpHealthCheck:
        port: 8080
        requestPath: /healthz
  targetRef:
    group: ""
    kind: Service
    name: api
```

Check it with `kubectl describe gateway external-http` and `kubectl describe httproute api`.

## Example: internal service (no public ingress)

Skip the Ingress, ManagedCertificate, and FrontendConfig. Keep the Deployment, Service, ServiceAccount, and BackendConfig. Use an internal load balancer if needed:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: worker
  annotations:
    networking.gke.io/load-balancer-type: "Internal"
spec:
  type: LoadBalancer
  selector:
    app.kubernetes.io/name: worker
  ports:
    - name: http
      port: 80
      targetPort: 8080
```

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
