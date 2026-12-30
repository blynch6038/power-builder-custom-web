# Development decisions and governance

2026-12-30 — consolidated existing direction plus proposed operating conventions, pending review of this documentation PR.

| ID | Decision | Status |
|---|---|---|
| D01 | Keep Custom iOS/web separate, preserve existing SwiftUI/static web architectures and original apps unchanged. | Existing direction |
| D02 | Keep shared backend contracts, account boundaries, local-first design and immutable assignment/history semantics. | Existing direction |
| D03 | Prioritize data integrity and approved catalog/domain rules before broad UI/analytics changes; do not assume all remediation phases shipped. | Existing direction |
| D04 | Focus design direction retained; original frame/export and desktop coverage must be verified. | Existing direction; reference validation pending |
| D05 | No database changes or production releases without explicit separate owner approval. Staging/testing uses authorized isolated fixtures. | Mandatory |
| D06 | GitHub branch/PR and task docs form handoff record; separate draft PRs for iOS/web, shared task ID and acceptance criteria; no self-merge. | Proposed for adoption |
| D07 | Store durable planning in project docs; use GitHub Issues for individual tasks once approved, link PRs by task ID. | Proposed for adoption |
| D08 | Keep public repository documentation sanitized; private details remain in authorized private sources. | Mandatory |
| D09 | Do not combine existing remediation/catalog branches blindly. Inspect diffs, dependencies, actual CI and decide integration strategy with owner. | Proposed for adoption |

Record new decisions with date, alternatives, rationale, affected platforms, approval evidence and follow-up. An AI-authored note alone cannot approve gated changes.
