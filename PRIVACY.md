# Privacy policy: gcp-devkit

**Last updated:** 2026-12-27

**Repository:** https://github.com/mohitkale/gcp-devkit

**Maintainer:** Mohit Kale

## Summary

This open source Claude Code plugin is distributed under the MIT License. It does not operate its own online service, analytics backend, or telemetry server. When you use it inside **Claude Code**, how prompts, tool use, and related data are handled is governed by **Anthropic** for the Claude product and account you use.

## What this plugin is

A developer plugin for **Google Cloud Platform** workflows (for example Terraform, Cloud Run, GKE, Cloud Functions, and IAM guidance).

## Data this plugin collects

The maintainers of this repository **do not** receive your source code, repository contents, or Claude conversations through this plugin. The plugin is a set of local files (skills, commands, hooks, and agents) consumed by Claude Code on your machine.

**Session hooks:** Optional Node.js scripts under `hooks/` may read files in your **current working directory** (for example to detect GCP-related project markers) and emit short text as **additional context** inside your Claude Code session. That runs locally where Claude Code is installed. This plugin does not send that output to a separate server operated by the plugin authors.

**Cost check:** `skills/gcp-cost-check/scripts/cost-check.cjs` runs read-only `gcloud` commands with your own Google Cloud login. The results stay in your agent session. Nothing goes to the plugin authors.

**Other agents:** the skills also work outside Claude Code. The company behind the agent you use then handles your prompts and tool results, under its own terms. The hooks do not run there.

**Third parties**

- **GitHub** hosts this source code. Use of GitHub is subject to the [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-privacy-statement).
- **Anthropic** provides Claude Code. Use is subject to [Anthropic's Privacy Policy](https://www.anthropic.com/legal/privacy) and any terms that apply to your workspace or organization.

## Plugin website

The canonical location for source, issues, and updates is the GitHub repository above. This plugin does not operate a separate consumer website or account system.

## Children

This plugin is a professional developer tool and is not directed at children.

## Changes

We may update this file when distribution or behavior materially changes. The current version always lives at `PRIVACY.md` in the repository root.

## Contact

Please use the repository issue tracker for support, bug reports, and privacy questions.
