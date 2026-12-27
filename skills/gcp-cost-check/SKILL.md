---
name: gcp-cost-check
description: Find idle or oversized Google Cloud resources that may be wasting money, without changing anything. Use when the user asks why their GCP bill is high, how to cut Google Cloud costs, or which VMs, disks, IP addresses, Cloud SQL instances, Cloud Run services, or GKE clusters are unused or too big.
license: MIT
compatibility: Needs Node.js 18 or later and the gcloud CLI, signed in.
allowed-tools: Bash(gcloud config get-value project) Read
---

# Check a project for wasted spend

Find resources that look idle or too big in one Google Cloud project, and explain what to do about each one. This skill only reads. The user makes every change.

## Inputs

The user gives a project id. If they do not, run `gcloud config get-value project`, show the result, and ask the user to confirm it before you continue.

## Steps

1. Run the bundled check for the confirmed project, from this skill's folder, the folder that holds this file:

```bash
node scripts/cost-check.cjs --project "<project-id>"
```

It lists VMs, disks, IP addresses, Cloud SQL instances, Cloud Run services, and GKE clusters. Then it asks Google's Recommender for suggestions in the places where those resources are. It skips any API that is off, and never turns one on.

2. If the check cannot run, explain the first error in one sentence and stop. These read-only roles cover it:
   - `roles/serviceusage.serviceUsageViewer` to see which APIs are on
   - `roles/recommender.viewer` for the suggestions
   - `roles/compute.viewer`, `roles/cloudsql.viewer`, `roles/run.viewer`, and `roles/container.clusterViewer` to list resources

3. If the Recommender API is off, say that idle and oversized suggestions are missing. Show this command for an owner to run, but do not run it yourself:

```bash
gcloud services enable recommender.googleapis.com --project=<project-id>
```

4. If the project has Terraform files, look for each resource name in them. A resource that Terraform manages must be changed in Terraform, or the next apply will undo the change.

## How to report

1. Start with one sentence: the project, and the most the user could save each month according to Google. If there is no estimate, say so.
2. List at most ten findings, biggest saving first. For each one, give the resource, the evidence, the possible saving, and what to check before acting.
3. Put findings that need the same decision together, such as five unattached disks.
4. For each finding the user wants to act on, show the exact command and say whether it can be undone. Prefer the step that can be undone, such as stopping before deleting, or taking a snapshot first.
5. End with what was not checked and why.

## Example

> `demo-project` could save up to 123 USD a month, by Google's own estimate.
>
> 1. **The VM `batch-1` looks idle (up to 73 USD).** Check with its owner that no monthly job uses it. Stopping it can be undone: `gcloud compute instances stop batch-1 --zone=us-central1-a --project=demo-project`
> 2. **The disk `old-data` has not been used for 17 days (up to 50 USD).** Deleting it cannot be undone, so take a snapshot first.
>
> GKE was not checked, because its API is off in this project.

## Be honest about the limits

- The savings are Google's estimates, not a promise. The real amount depends on discounts and on what else changes.
- Idle does not mean unneeded. Standby databases, monthly jobs, and disaster recovery resources can look idle.
- An empty result covers only the parts that were checked. The check does not look at Cloud Storage, BigQuery, logging, network traffic, or committed use discounts.
- Google needs some history first. For example, it only looks at Cloud SQL instances older than 30 days.

## Do not

- Do not run any command that stops, resizes, deletes, or creates a resource, or that turns on an API. Show the command and let the user run it.
- Do not mark a recommendation as claimed, succeeded, dismissed, or failed.
- Do not guess a price. Use Google's estimate, or say that there is none.
- Do not check several projects unless the user names them.
