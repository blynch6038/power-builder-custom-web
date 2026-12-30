# Validation and release evidence — Web

Use isolated synthetic fixtures; never use production credentials, real workout logs or unapproved DB changes. Prefer existing tests from the actual task base. Record exact SHA, commands, exit codes and artifacts. No tests were executed for the documentation-only audit.

## Known checks
- Main: `node --check app.js` and `node --test tests/*.test.cjs` (assignment, progression and session-end files confirmed).
- Local static server: `python3 -m http.server 8000`; use intercepted requests/fixtures or isolated test environment, not production authentication.
- Remediation branch workflow uses Node fixtures and `node tests/browser-smoke.cjs` with isolated Playwright runner. Follow the task branch's dependency/setup instructions; no new package locking/deployment changes.
- Catalog rehearsal branch workflow uses `node test-catalog-client.mjs` and `node test-custom-web-ci.mjs` after appropriate Playwright setup. Review isolated auth rehearsal before running; no database changes without authorization.
- Validate responsive viewports, keyboard, accessibility, PWA offline/reconnect and cache update behavior in a nonproduction preview.

## Cross-client acceptance matrix
| Area | Required evidence |
|---|---|
| Auth/access | Invite/role boundaries, self-assignment and cross-account denial with synthetic users |
| Offline/sync | Pending edits, retries, stale pulls, competing devices, duplicate prevention, pause/resume and terminal sessions |
| Workout | Set/load/reps/time/distance, RPE, substitution, warm-up/excused/partial/cancel semantics, notes and history |
| Plans | Repeated occurrences, pinned version, future edits, import/review, schedule/timezone, no history loss |
| Catalog | Stable IDs, aliases, equipment filters and same-equipment alternatives, unknown mapping, legacy compatibility |
| Progress | Cross-client fixture outcomes, unit conventions, valid estimates, no fabricated or duplicate metrics |
| UI | Approved reference comparisons, mobile/desktop as applicable, accessibility and readable states |
| Release | Signed-off PRs, exact SHAs, test evidence, compatibility and rollback; explicit owner approval |

A return report must list passed/failed/not-run checks, residual risk, and approval needs. Never call deployment, release, production migration or workflow dispatch during validation.
