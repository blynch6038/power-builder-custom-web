# Power Builder Custom — Web agent instructions

Scope: this Custom repository only. Start each task with [HANDOFF](docs/HANDOFF.md), [development status](docs/DEVELOPMENT_STATUS.md), [requirements](docs/REQUIREMENTS.md), [backlog](docs/BACKLOG.md), [architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md) and [testing](docs/TESTING.md).

- Treat the approved task's exact scope, base SHA, acceptance criteria and authorization as binding. A backlog item, prior approval of a broad plan, or the presence of code is not authorization to begin unrelated work. If the active handoff is inactive or ambiguous, stop and request a specific task.
- Inspect existing work and branches first. Do not overwrite or duplicate work in `remediation/data-integrity` or `feature/shared-catalog-rehearsal`. Prefer the approved task branch/specified base, not an arbitrary combined branch. Never force-push, delete branches, or alter unrelated work.
- Preserve iOS/web behavioral parity, stable identifiers, local-first offline operation, account boundaries, pinned assignment snapshots, historical prescriptions/results and unit conventions. Do not change original Power Builder applications; any existing original-history access stays read-only and user-scoped.
- Keep the existing static HTML/CSS/JS PWA architecture; do not introduce a framework migration. Respect existing dependencies and release channels.
- Use synthetic fixtures and isolated test accounts only. Never access real workout records for tests, expose secrets, commit environment files, or connect fixtures to production. Treat production credentials as unavailable for development.
- No database changes (including schema, data, migrations, RLS, auth or grants), production deploys, PR merges, signing/distribution or release-workflow changes without separate explicit owner approval. The current documentation task grants none. Ask before provisioning a new paid resource. Merging to main can deploy GitHub Pages; never push or merge there without release approval.
- Run the relevant tests in [TESTING](docs/TESTING.md), record commands, results and gaps. Never report a test as passed when not run. If native testing is unavailable, mark it blocked.
- Return a draft PR with scope, task ID, base/head SHAs, changed paths, tests, cross-platform parity notes, database/release impact, risks and rollback. Update the task's status on the branch, with evidence; distinguish implementation from validation and release. Do not merge your own PR.
- This repository is public. Use public-safe technical summaries only; never publish personal details, internal infrastructure, private repository contents or confidential plans.

If instructions conflict or a scope/approval gate is unclear, stop and ask the owner.
