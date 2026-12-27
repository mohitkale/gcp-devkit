# Example: a Cloud Run service

```hcl
resource "google_service_account" "api" {
  account_id   = "api-runtime"
  display_name = "Runtime SA for api Cloud Run service"
}

resource "google_cloud_run_v2_service" "api" {
  name     = "api"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  # Defaults to true since provider 6. Terraform cannot delete or replace the service while it is on.
  deletion_protection = var.environment == "prod"

  template {
    service_account = google_service_account.api.email
    scaling {
      min_instance_count = 1
      max_instance_count = 10
    }
    max_instance_request_concurrency = 80

    containers {
      image = "us-central1-docker.pkg.dev/${var.project_id}/app/api:1.0.0"
      ports {
        container_port = 8080
      }
      resources {
        limits = {
          cpu    = "1000m"
          memory = "512Mi"
        }
        cpu_idle = true
      }
      startup_probe {
        http_get {
          path = "/healthz"
          port = 8080
        }
        initial_delay_seconds = 2
        timeout_seconds       = 2
        period_seconds        = 5
        failure_threshold     = 6
      }
    }
  }

  traffic {
    type    = "TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST"
    percent = 100
  }

  labels = {
    environment = var.environment
    owner       = "platform"
    managed-by  = "terraform"
  }
}

output "api_url" {
  value       = google_cloud_run_v2_service.api.uri
  description = "Cloud Run service URL."
}
```
