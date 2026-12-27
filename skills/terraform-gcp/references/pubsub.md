# Example: a Pub/Sub topic and subscription

```hcl
resource "google_pubsub_topic" "orders" {
  name = "orders"

  message_retention_duration = "604800s"

  labels = {
    environment = var.environment
    owner       = "platform"
    managed-by  = "terraform"
  }
}

resource "google_pubsub_topic" "orders_dlq" {
  name = "orders-dlq"
}

resource "google_pubsub_subscription" "worker" {
  name  = "orders-worker"
  topic = google_pubsub_topic.orders.id

  ack_deadline_seconds       = 60
  message_retention_duration = "604800s"
  enable_exactly_once_delivery = true

  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "600s"
  }

  dead_letter_policy {
    dead_letter_topic     = google_pubsub_topic.orders_dlq.id
    max_delivery_attempts = 5
  }

  expiration_policy {
    ttl = ""
  }
}
```
