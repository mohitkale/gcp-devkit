# Example: an Artifact Registry Docker repository

```hcl
resource "google_artifact_registry_repository" "app" {
  location      = var.region
  repository_id = "app"
  description   = "Container images for the application."
  format        = "DOCKER"

  cleanup_policies {
    id     = "keep-last-10"
    action = "KEEP"
    most_recent_versions {
      keep_count = 10
    }
  }

  cleanup_policies {
    id     = "delete-untagged"
    action = "DELETE"
    condition {
      tag_state  = "UNTAGGED"
      older_than = "2592000s"
    }
  }

  labels = {
    environment = var.environment
    owner       = "platform"
    managed-by  = "terraform"
  }
}
```
