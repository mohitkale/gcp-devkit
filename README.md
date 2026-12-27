# GCP DevKit

GCP DevKit gives your AI coding agent a practical Google Cloud playbook for the moments that matter: a Cloud Run service is failing, IAM is too broad, Terraform needs to be safe by default, or a GKE workload needs a clean path to production. It is a full plugin for Claude Code, and its skills follow the open Agent Skills format that Codex, Cursor, and other agents read.

It does not deploy into your account on its own. Instead, it helps you inspect, diagnose, generate, and verify with clear next steps that stay under your control.

## Why install it

- Get an incident-ready path for Cloud Run, GKE, Cloud Run functions, Pub/Sub, and IAM failures.
- Generate conservative Terraform with variables, labels, private defaults, and least-privilege IAM guidance.
- Find idle or oversized resources, with Google's savings estimate and what to check before you act.
- Review IAM bindings and user-managed service account keys before a handoff or release.
- Create safer Cloud Run, GKE, and Firestore starting points without having to remember every platform-specific detail.
- Keep GCP context relevant in Claude Code: lightweight local hooks recognize Terraform, Cloud Run, App Engine, and Firestore artifacts in the project you opened.

```mermaid
flowchart LR
  A[Your repository] --> B{What do you need?}
  B -->|Investigate| C[Diagnose logs and configuration]
  B -->|Build| D[Generate Terraform or manifests]
  B -->|Review| E[Audit IAM or Firestore rules]
  C --> F[Evidence and next verification]
  D --> F
  E --> F
  F --> G[You choose whether to make cloud changes]
```

## What it helps with

| Situation | Ask Claude Code |
| --- | --- |
| A Cloud Run revision is returning errors | `/gcp-devkit:gcloud-debug api in us-central1` |
| You need a predictable Cloud Run deployment package | `/gcp-devkit:cloud-run-deploy node api in us-central1` |
| You want to see who has risky IAM access | `/gcp-devkit:gcp-iam-audit my-project-id` |
| Your bill is high and you want to know what is idle | `/gcp-devkit:gcp-cost-check my-project-id` |
| You are starting a new GCP Terraform module | `/gcp-devkit:terraform-gcp Cloud Run API with Cloud SQL` |
| A GKE workload needs Workload Identity, HTTPS, and Gateway or Ingress | `/gcp-devkit:gke-manifest API at api.example.com` |
| You need a Firestore rules review | `/gcp-devkit:firestore-rules audit firestore.rules` |
| You want a quick environment and project check | `/gcp-devkit:doctor` then `/gcp-devkit:project` |

In other agents, use the skill name without the `/gcp-devkit:` prefix. `doctor`, `project`, and `full-audit` are Claude Code commands, not skills. The old name `/gcp-devkit:iam-audit` still works.

For a multi-step move from AWS or Azure, explicitly ask Claude Code to use the `gcp-devkit:migration-planner` agent. It will plan phases and tradeoffs; it does not make cloud changes.

## Install

### Claude Code

You need [Claude Code](https://code.claude.com/docs/en/setup). Inside a Claude Code session, run:

```text
/plugin marketplace add mohitkale/gcp-devkit
/plugin install gcp-devkit@gcp-devkit-marketplace
/reload-plugins
```

Then try it. This only reads your local setup and active project:

```text
/gcp-devkit:doctor
```

To update later, run `/plugin marketplace update gcp-devkit-marketplace`, then `/reload-plugins`.

If you want several of my plugins, add the shared marketplace once instead: `/plugin marketplace add mohitkale/claude-plugins`, then `/plugin install gcp-devkit@mohitkale-plugins`.

### Try it in Claude Code without installing

Download the source and load it for one session. This works the same on macOS, Linux, and Windows:

1. Download [the latest source as a ZIP](https://github.com/mohitkale/gcp-devkit/archive/refs/heads/main.zip) and extract it.
2. Start Claude Code with the extracted folder:

```bash
claude --plugin-dir ./gcp-devkit-main
```

If you cloned the repository, run `claude --plugin-dir .` from its root. Only load plugin code from a source you trust.

### Codex, Cursor, and other agents

The skills use the open [Agent Skills](https://agentskills.io) format. Install them with the [`skills`](https://github.com/vercel-labs/skills) command, which needs Node.js 22.20 or later:

```bash
npx skills add mohitkale/gcp-devkit
```

It asks which skills and which agent you want. To add one skill to Codex, for example:

```bash
npx skills add mohitkale/gcp-devkit --skill gcloud-debug --agent codex
```

Then ask in your own words, such as "why is my Cloud Run service returning 503?" In Codex you can also type `$` and the skill name.

The skills follow the format, and tests check that each one works when its folder is copied alone. They have not been tested inside Codex or Cursor. Commands, subagents, and hooks come only with the Claude Code plugin.

## See what is wasting money

```text
/gcp-devkit:gcp-cost-check my-project-id
```

You get the biggest possible savings first, with a check to make before you act:

```text
Google's estimate: up to 123.00 USD a month if every suggestion with a price fits

1. Idle VM: batch-1 (us-central1-a), up to 73.00 USD a month
   What Google Cloud shows: Save cost by stopping idle VM 'batch-1'.
   Before you act: Ask the owner, then stop it. A stopped VM still pays for its disks and reserved IP addresses.
```

It needs `gcloud` and read-only access. Suggestions and savings come from Google's Recommender API. Without that API, it still finds unattached disks, unused IP addresses, and stopped instances.

## What runs locally

The Claude Code plugin contains skills, three optional specialist agents, and two small Node.js hooks. Other agents get only the skills:

| Component | Purpose | When it runs |
| --- | --- | --- |
| `session-start` hook | Detects common GCP project artifacts and suggests a relevant skill | Claude session start or resume |
| `post-tool-use` hook | Reminds you to verify a Terraform, Cloud Run, GKE, IAM, or Cloud Build action | After a Bash command matching those patterns |
| `gcp-cost-check` script | Lists resources and recommendations with read-only `gcloud` commands | When you ask for a cost check |
| GCP commands and skills | Give Claude structured, scoped guidance | Only when you invoke or Claude selects them |

The hooks examine local filenames and Bash tool metadata. They do not operate a telemetry service and do not send data to a plugin-owned server. See [PRIVACY.md](PRIVACY.md) for the full disclosure.

## Safety boundaries

GCP DevKit is designed to make the safe path easy:

- It never runs destructive GCP commands without your explicit approval.
- The cost check only lists resources and recommendations. It never stops, resizes, or deletes anything, and never turns on an API.
- IAM review is read-only and no longer writes policy files into your repository.
- It never asks to display service account key contents, Secret Manager values, or environment secrets.
- Generated Terraform stops at formatting and validation. You decide whether to run `plan`, `apply`, or `destroy`.
- In Claude Code, a hook reminds you to verify the result after a state-changing command.

Know which protection comes from where:

| Protection | Claude Code plugin | Other agents |
| --- | --- | --- |
| Skills tell the agent to read first and leave changes to you | Yes | Yes |
| Reminder to verify after a state-changing command | Yes, from a hook | No |
| A lock that stops a change | No | No |

Instructions guide an agent but cannot stop it. Keep your agent's own approval prompts on.

Cloud credentials remain your responsibility. Use a least-privilege account and confirm the active project before any action that changes cloud state.

## Requirements

- Claude Code, or another agent that reads the Agent Skills format.
- A supported Node.js LTS version, such as 24, for the cost check and the optional hooks.
- `gcloud` installed and authenticated when using live GCP inspection or diagnostics.
- Terraform when you want to format or validate Terraform output.
- `kubectl` when you want to apply or inspect GKE manifests.

You can still use the Firestore rules guidance and generate infrastructure files without a live GCP account. The `/gcp-devkit:doctor` command tells you what is missing before you begin.

## A short first run

1. Open the repository you want to work on with Claude Code.
2. Run `/gcp-devkit:doctor` to see the available toolchain and active identity.
3. Run `/gcp-devkit:project` and confirm the target project before a deployment or IAM task.
4. Choose one focused workflow, such as a Cloud Run diagnosis or IAM audit.
5. Review every generated command and apply changes only when the target project and impact are correct.

## How it is tested

Every pull request runs the hook tests, the content checks, the manifest checks, and a check that every skill works when its folder is copied alone. You can run the same tests with Node.js and nothing else:

```bash
node tests/run.js
node tests/post-tool-use.js
node tests/content.js
node tests/cost-check.js
node tests/skills.js
```

The tests never call a live Google Cloud account, so the generated commands and Terraform are not run against real resources. Run `/gcp-devkit:doctor` in your own environment before you use live diagnostics.

An earlier release, checked in an offline container:

![Terminal capture of the plugin tests passing in an offline Docker container](docs/assets/docker-validation.svg)

## Release checklist

Before publishing a release:

1. Run `claude plugin validate .claude-plugin/plugin.json --strict` and `claude plugin validate .claude-plugin/marketplace.json --strict`.
2. Run the Docker validation command in [docs/release-checklist.md](docs/release-checklist.md).
3. Bump the version in `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, and `plugin.json`.
4. Add a dated entry to [CHANGELOG.md](CHANGELOG.md), create a `gcp-devkit--vX.Y.Z` tag with `claude plugin tag .`, and attach the verified ZIP to the GitHub release.
5. Add the repository marketplace in a clean Claude Code profile and install the released version before announcing it.

## Contributing and support

Please report issues through the repository issue tracker. Do not include credentials, service account keys, or production log payloads containing sensitive data in an issue.

## License

MIT. See [LICENSE](LICENSE).
