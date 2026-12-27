# Example: an internal service with no public access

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
