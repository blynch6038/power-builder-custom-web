# Development status — Web

Audit date: 2026-12-30. Verified GitHub branch comparisons and selected files; no builds, deployed-site checks, production DB inspection, device tests or CI run review in this audit.

| Ref | SHA | Evidence and status |
|---|---|---|
| main | `5875f275f30138ae09185b5109aa1124da10fc1c` | Baseline; commit history records partial/cancel workout completion and protection against closed drafts reappearing, assignment/self-assignment fixes, RPE/load recommendations/substitutions and read-only original history fallback. Runtime not verified. |
| remediation/data-integrity | `372beb6c3e36cb1af0b88ead9959b9ec144e9ab0` | 7 commits ahead, zero behind main at review. Unmerged; app/style/cache changes, schedule/timer, session-end and sync-integrity fixtures, browser smoke validation workflow. Contains a database gate proposal; no approval to apply it. |
| feature/shared-catalog-rehearsal | `4570ce86b20b28e8b15f1140f9f79926e4de06ab` | 11 commits ahead, zero behind main. Unmerged; catalog client, browser and isolated auth rehearsal files/workflows. Presence of rehearsal assets is not proof of passing tests or production import. |

No open GitHub issues or PRs were returned by the repository-scoped searches at audit time (before these documentation PRs).

## Status distinctions
- **On main / source evidence:** change recorded in selected baseline commits; does not mean released or tested.
- **Branch work / unmerged:** inspect actual implementation and CI for the exact head before starting overlapping work.
- **Planned / needs confirmation:** no verified completion; see [BACKLOG](BACKLOG.md).
- **Blocked / approval:** schema/import/policy/deploy/distribution or missing platform/design/test evidence.
- **Validated:** only after attaching matching test runs, device/browser results and exact SHAs.

Recent project planning includes the consolidated exercise catalog, remediation and Focus design and multiweek program support. Their integration/release state is not established by this audit. Reconcile prior work with branch evidence first; do not mark all phases complete based on historical approvals.

Next: review these documentation PRs, then choose one pilot task, confirm intended base for both clients, verify CI/status and reconcile overlapping branch changes. No implementation task is active.
