# ChatGPT ↔ Codex handoff — Web

**State: INACTIVE — documentation foundation only.** Owner authorization 2026-12-30 is for phases 1–3 of the handoff setup (audit, documentation, backlog) as documentation-only draft PRs. It authorizes no application changes, database changes, production deployment or changes to original Power Builder.

## Current handoff
- ID: PBC-HANDOFF-001
- Baseline: `main` at `5875f275f30138ae09185b5109aa1124da10fc1c`
- Deliverable: Markdown documentation only, in a dedicated branch/draft PR; verify changed filenames only.
- Workstreams already in progress: see [DEVELOPMENT_STATUS](DEVELOPMENT_STATUS.md). Do not edit or merge them here.
- Acceptance: docs summarize current evidence, backlog and explicit gates; do not touch code, workflows, databases or original apps.
- Next coding task: not assigned. Wait for owner-approved task before editing application code.

## Template — replace only after a specific task is approved

- Task ID / GitHub issue:
- State: approved / in progress / blocked / review / validated / released
- Owner approval, date and scope:
- Target client(s) and exact base SHA(s); existing branches to preserve:
- Objective / context / requirements IDs:
- Scope and non-goals:
- Dependencies, design references and decisions:
- Acceptance criteria, test commands and required platform evidence:
- Database, auth, deployment and cost impact; separate approvals:
- Rollback and compatibility:
- Output: draft PR link(s), head SHA(s), changed files, tests with results, unresolved issues and requested approvals.

## Workflow
1. ChatGPT prepares a task record, using the current repo/branch evidence and approved requirements. Owner approves exact scope; create an issue or update a task-specific handoff on a review branch.
2. Codex selects the correct environment/ref, reads AGENTS and task record, checks both platform contracts and existing branches, and implements only approved work. Do not assume the latest docs on main are available on a feature branch; provide the approved handoff explicitly or select its reviewed commit. Never blindly merge branches to acquire docs.
3. Codex returns separate draft PR(s) sharing task ID and writes test evidence/status. No merging or deployment by the coding agent.
4. ChatGPT reviews PR diffs, CI and acceptance; owner decides next steps, DB approvals and releases separately.
5. Refresh development status/backlog after review. Mark release only when evidence confirms actual deployment.

Reusable task prompt: “Read AGENTS.md and docs/HANDOFF.md at the approved ref. If the handoff is inactive, stop. Otherwise implement only the approved task, record tests and gaps, and prepare draft PRs. Do not modify databases, deploy, merge, or change original apps without explicit separate approval.”
