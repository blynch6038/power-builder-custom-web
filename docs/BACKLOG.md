# Consolidated development backlog

2026-12-30. Planning inventory derived from previously approved direction and repository audit. IDs below retain original remediation work-package groupings where possible. No new coding authority. Branch work is not equivalent to completion. Actual per-task status requires code/test evidence.

| Group | Priority | Scope / acceptance | Current disposition |
|---|---|---|---|
| A01/A02 | P0/P1 | Freeze both refs, reconcile existing work and CI; confirm Focus source/coverage | Baseline audit done; runtime and design reference open |
| B01–B03 | P0 | Reproduce sync issues, pending queue/conflicts, pagination, terminal drafts; no loss or duplicate | Remediation branch work; verify and identify residual DB gate |
| B04–B07 | P0 | Scoped backup, input/units, progression rules and parity contract tests | Verify remediation branch coverage; rule sign-off and native validation needed |
| C01/C03/C04 | P1 | Occurrence/set identity, pinned plan versions, future-only change scope and substitutions | Contract proposal/branch work; DB-dependent changes held |
| C02 | P1 | Consolidated shared catalog, equipment filtering, same-equipment alternatives, stable mappings | Separate catalog rehearsal branches; validate exact approved mapping and isolated tests; no production import |
| C05/F06 | P1/P2 | Account lifecycle and access review, explicit deletion/removal scope | Owner decision and separate auth/destructive approval |
| D01–D06 | P1 | Logging, weekly completion, timer, plan and import parity, analytics and correction | Review both branches against acceptance, no blanket completion claim |
| E01–E04 | P1 | Focus native/responsive components and accessibility | Verify source frames, functional states and existing implementation first |
| F01–F05 | P2 | Plate calculator, equipment reference, bulk history, dated notes and iOS Live Activity | Review current implementation and owner-selected release subset |
| G01–G03 | P0 gate | Cross-client regression, staging/device/browser evidence, coordinated release and rollback | Not independently verified; release requires approval |
| PROGRAM | P1 | Verify multiweek program content/scheduling, substitutions, and parity | Verify existing support and branch/device state; no new plan rewrite |

Suggested order: reconcile existing branches/CI -> choose specific fixture-only pilot -> address proven sync/data gaps -> catalog and shared contracts with approvals -> UI/analytics -> integrated validation. Do not restart previously implemented work without evidence. Track issue ID, platform, branch/base, dependencies, acceptance, approval and evidence per work item.

