# Security decisions

Dated log, newest first.

## 2026-11-30 — Approval-link merge-guard CI caller (read-only)

- **Change:** add a caller workflow for the shared approval-link merge guard in `openscaffold-core`, pinned to `openscaffold-core` main `b8ca397b810f302b46c94c2e3596473afc2a409c` (squash-merge of #45). `OpenDesignHome` `main` auto-deploys to production, so the caller sets `auto_deploys: true`. This PR is CI and docs only. It does not merge, does not deploy, does not change branch protection, and does not add secrets or write permissions.
- **Why:** production auto-deploys from `main` should fail do-not-merge PRs outright and require a checkable `Approved-by` line before a PR looks mergeable.
- **Scope:** the workflow requests only `contents: read` and `pull-requests: read` and uses the default `github.token`. The check never itself approves a change. The types include `edited`, `labeled`, and `unlabeled` so an edited body or label change re-runs the check. The check is not marked required in branch protection.
