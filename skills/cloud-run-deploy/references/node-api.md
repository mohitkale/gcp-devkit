# Example: a Node.js API on Cloud Run

File `Dockerfile`:

```dockerfile
# syntax=docker/dockerfile:1

FROM node:24.24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

FROM node:24.24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
RUN addgroup -S app && adduser -S app -G app
COPY --from=deps --chown=app:app /app/node_modules ./node_modules
COPY --chown=app:app . .
USER app
EXPOSE 8080
CMD ["node", "server.js"]
```

File `service.yaml`:

```yaml
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: api
  labels:
    cloud.googleapis.com/location: us-central1
  annotations:
    run.googleapis.com/ingress: internal-and-cloud-load-balancing
    run.googleapis.com/minScale: "1"
    run.googleapis.com/maxScale: "10"
spec:
  template:
    metadata:
      annotations:
        run.googleapis.com/cpu-throttling: "false"
        run.googleapis.com/startup-cpu-boost: "true"
    spec:
      serviceAccountName: api-runtime@PROJECT_ID.iam.gserviceaccount.com
      containerConcurrency: 80
      timeoutSeconds: 60
      containers:
        - name: api
          image: us-central1-docker.pkg.dev/PROJECT_ID/app/api:1.0.0
          ports:
            - name: http1
              containerPort: 8080
          env:
            - name: NODE_ENV
              value: production
          resources:
            limits:
              cpu: "1"
              memory: 512Mi
          startupProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 2
            timeoutSeconds: 2
            periodSeconds: 5
            failureThreshold: 6
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 10
            timeoutSeconds: 2
            periodSeconds: 30
            failureThreshold: 3
  traffic:
    - percent: 100
      latestRevision: true
```

One-time setup (run once per project):

```bash
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com

gcloud artifacts repositories create app \
  --repository-format=docker \
  --location=us-central1

gcloud iam service-accounts create api-runtime \
  --display-name="Runtime SA for api Cloud Run service"

gcloud projects add-iam-policy-binding PROJECT_ID \
  --member=serviceAccount:api-runtime@PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/logging.logWriter

gcloud projects add-iam-policy-binding PROJECT_ID \
  --member=serviceAccount:api-runtime@PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/monitoring.metricWriter
```

Build and push the image. Pin the tag to the git SHA or a semver version:

```bash
TAG=1.0.0
docker build -t us-central1-docker.pkg.dev/PROJECT_ID/app/api:$TAG .
docker push us-central1-docker.pkg.dev/PROJECT_ID/app/api:$TAG
```

Deploy by applying the manifest:

```bash
gcloud run services replace service.yaml --region us-central1
```

Verify:

```bash
gcloud run services describe api --region us-central1 --format='value(status.url)'
gcloud run revisions list --service api --region us-central1 --limit 3
```

If the service must be reachable from the public internet:

```bash
gcloud run services add-iam-policy-binding api \
  --region us-central1 \
  --member=allUsers \
  --role=roles/run.invoker
```

For internal-only services, do not add `allUsers`. Keep the ingress annotation `internal-and-cloud-load-balancing` and call the service from other GCP workloads or through a load balancer.
