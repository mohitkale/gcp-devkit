# Example: Cloud SQL for PostgreSQL with a private IP

Look up the target VPC with a data source. Replace `default` with the VPC name your project uses.

```hcl
data "google_compute_network" "vpc" {
  name = "default"
}

resource "google_compute_global_address" "private_ip_alloc" {
  name          = "cloudsql-private-range"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 16
  network       = data.google_compute_network.vpc.self_link
}

resource "google_service_networking_connection" "private_vpc" {
  network                 = data.google_compute_network.vpc.self_link
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.private_ip_alloc.name]
}

resource "google_sql_database_instance" "app" {
  name             = "app-${var.environment}"
  region           = var.region
  database_version = "POSTGRES_18"

  depends_on = [google_service_networking_connection.private_vpc]

  settings {
    edition           = "ENTERPRISE" # needed for db-custom tiers on Postgres 16 and later
    tier              = "db-custom-2-7680"
    availability_type = var.environment == "prod" ? "REGIONAL" : "ZONAL"
    disk_size         = 50
    disk_type         = "PD_SSD"
    disk_autoresize   = true

    ip_configuration {
      ipv4_enabled    = false
      private_network = data.google_compute_network.vpc.self_link
      ssl_mode        = "ENCRYPTED_ONLY"
    }

    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
      start_time                     = "03:00"
      transaction_log_retention_days = 7
    }

    insights_config {
      query_insights_enabled = true
    }

    user_labels = {
      environment = var.environment
      owner       = "platform"
      managed-by  = "terraform"
    }
  }

  deletion_protection = var.environment == "prod"
}

resource "google_sql_database" "app" {
  name     = "app"
  instance = google_sql_database_instance.app.name
}
```
