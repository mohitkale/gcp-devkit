# Example: an HTTP API with Workload Identity, BackendConfig, and ManagedCertificate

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
