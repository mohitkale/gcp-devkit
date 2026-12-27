# Example: a Cloud Storage bucket with lifecycle rules

```hcl
resource "google_storage_bucket" "artifacts" {
  name                        = "${var.project_id}-artifacts-${var.environment}"
  location                    = var.region
  force_destroy               = false
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type          = "SetStorageClass"
      storage_class = "NEARLINE"
    }
  }

  lifecycle_rule {
    condition {
      age = 365
    }
    action {
      type = "Delete"
    }
  }

  labels = {
    environment = var.environment
    owner       = "platform"
    managed-by  = "terraform"
  }
}
```
