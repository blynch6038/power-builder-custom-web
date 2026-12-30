# Power Builder Custom — architecture (Web)

Baseline audit: 2026-12-30. Main: `5875f275f30138ae09185b5109aa1124da10fc1c`. This is a source/documentation snapshot, not a production or runtime attestation.

## Product boundaries
- Separate native SwiftUI iOS and responsive static web/PWA clients; shared backend contracts, invite-only Supabase authentication and account-scoped Custom data. Original Power Builder is a separate product; do not write to its history or change its clients.
- Custom uses flexible workouts, plans, pinned assignment snapshots, session actuals, recommendations, notes and progress. Keep plan definitions separate from logged actuals; history must not be rewritten by edits to future prescriptions.
- Local-first: preserve user-scoped cache and pending changes, retry safely and reconcile remote updates without duplicate sessions or silent overwrite. The intent is equivalent behavior across clients, not identical UI code.
- Existing read-only original-history recommendation fallback is recorded in main commit history; validate authorization and behavior rather than assuming a full history import exists.
- Shared catalog and more robust sync/occurrence contracts are separate workstreams; see [DEVELOPMENT_STATUS](DEVELOPMENT_STATUS.md). No migration authorized here.

## Web implementation
- Static `index.html`, `app.js`, `styles.css`, `sw.js`; no framework replacement. Serve the directory over HTTP for local testing.
- README describes dedicated Custom tables, account-scoped local cache, pending sync, RLS and pinned plan versions. Verify actual contract and policies only under approved read-only review.
- GitHub Pages deployment workflow `.github/workflows/static.yml` publishes on pushes to main and manual dispatch; uploads repository root. Documentation on main can be publicly served. Do not merge or run deployment without approval.

## Contract priorities
Identity/ownership -> stable plan/occurrence/set identifiers -> actuals/units/status -> sync revisions and conflicts -> progression and analytics. Define both client outcomes and fixtures before implementing shared contract changes. Database proposals require separate approval, rehearsal and compatibility/rollback evidence.
