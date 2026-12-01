# Security decisions

Dated log, newest first.

## 2026-11-30 — Approval-link merge-guard CI (inlined, read-only)

- **Change:** replace the `openscaffold-core` reusable-workflow caller with a self-contained approval-link merge-guard workflow. The checker logic is inlined from `openscaffold-core` `.github/workflows/approval-link-merge-guard.yml` at `b8ca397b810f302b46c94c2e3596473afc2a409c` (squash-merge of #45), with `auto_deploys` set to true because `OpenDesignHome` `main` auto-deploys to production. This PR is CI and docs only. It does not merge, does not deploy, does not change branch protection, and does not add secrets or write permissions.
- **Why:** production auto-deploys from `main` should fail do-not-merge PRs outright and require a checkable `Approved-by` line before a PR looks mergeable. This repository is public, so GitHub will not let it call the private reusable workflow in `openscaffold-core`; the copy is inlined for that reason. The Approved-by and do-not-merge rules are unchanged from core.
- **Scope:** the workflow requests only `contents: read` and `pull-requests: read` and uses the default `github.token`. The check never itself approves a change. The types include `edited`, `labeled`, and `unlabeled` so an edited body or label change re-runs the check. The check is not marked required in branch protection.
