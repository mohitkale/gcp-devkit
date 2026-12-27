# Example: Gateway instead of Ingress

Use the Deployment, ServiceAccount, and Service from [ingress-api.md](ingress-api.md), without the two Service annotations. Skip the BackendConfig, FrontendConfig, ManagedCertificate, and Ingress. Gateway does not use them.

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
