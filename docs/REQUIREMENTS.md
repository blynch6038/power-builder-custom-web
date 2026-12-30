# Approved direction and requirements

Status: consolidated planning baseline, 2026-12-30. These requirements describe intended behavior, not a claim of delivery or a new implementation authorization. See [BACKLOG](BACKLOG.md) for work packages and [HANDOFF](HANDOFF.md) for the current assignment.

| ID | Requirement | Acceptance summary |
|---|---|---|
| R01 | Custom-only scope and invite-only, account-scoped access | No unauthorized cross-user read/write, no changes to original product, original history read-only for supported recommendation fallback. |
| R02 | Flexible local-first workout and plan lifecycle | Create/edit/import/reorder, assignments including self-assignment where authorized, pinned versions, scheduled workouts, history preserved; both clients can work offline and reconcile. |
| R03 | Reliable session logging and recovery | Stable IDs, notes, actual sets, pause/resume, partial completion and cancellation; no duplicate/closed draft resurrection, silent overwrite or loss on reconnect. |
| R04 | Shared exercise catalog and substitutions | Stable movement/equipment IDs, aliases, same-equipment alternative filtering, explicit units; preserve history and unknown mappings. Approved catalog content does not authorize a database import. |
| R05 | Equivalent progression and load semantics | Working-set actuals, RPE 1–10, incomplete/excused/warm-up/cancel handling, per-hand dumbbell/carry conventions and equipment increments, consistent fixtures; confirm policy decisions before applying. |
| R06 | Schedule and completion semantics | Distinct occurrence/set identities, catch-up, excused/reopened status, no duplicate credit, immutable snapshots and future-only version changes where authorized. |
| R07 | Training execution and progress parity | Accessible workout logging, rest timer, weekly completion, usable analytics and individual history corrections. Compare both platforms and avoid inventing data. |
| R08 | Focus interface direction | Preserve approved visual direction and mobile hierarchy, responsive web and native components. Verify actual design reference and missing states before declaring pixel parity. |
| R09 | Backup/export and lifecycle safeguards | Account-scoped export/recovery with no other-user data or secrets. Confirm removal/deletion scope separately, especially shared auth. |
| R10 | Staging and release controls | Synthetic tests, separate branch PRs and cross-client validation; explicit approval for database changes and production releases. |
| R11 | Multiweek/custom program compatibility | Preserve flexible program model including imported multiweek programs; verify program availability on selected branch/device, do not hard-code the original fixed bench program. |

Do not expand feature scope based only on these summaries. Maintain scope, approved acceptance criteria and test evidence in the individual handoff.
