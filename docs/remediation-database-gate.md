# Power Builder Custom — database approval gate (proposal only)

**Status:** Not applied. No migrations, records, RLS, auth, original app or production release changes. Verified read-only Custom table/constraint metadata on December 24, 2026. This document is a proposed contract for approval to rehearse on an isolated synthetic database; it is not an executable migration or authorization to modify production.

## What requires database support

- Today can display the pinned schedule from existing data. However, the session currently identifies only an assignment and a workout snapshot, not a week/day occurrence. Reusing the same workout across weeks makes historical attribution ambiguous. Never infer old occurrences solely from a workout name, template ID, timestamp or workout day.
- Current plans have a primary key on id and a unique (id, version); assignments have a composite foreign key (plan_id, plan_version). Preserve this FK. A new plan version needs a new row ID, and existing pinned assignments must keep referencing their original row/version/snapshot.
- Client compare-and-swap against updated_at reduces races for the new clients but cannot guarantee preservation against an older client performing unconditional writes. Server concurrency enforcement requires an explicit staged rollout and compatibility testing.
- The exercise catalog v0.4 is approved for content but its shared implementation/migration plan is a separate initiative. Do not upload it here, rewrite history, or remove holds.

## Proposed additive contract (rehearse with synthetic data only)

| Object | Additions | Compatibility |
|---|---|---|
| power_custom_sessions | nullable scheduled_occurrence_key text, scheduled_on date; index on (user_id, assignment_id, scheduled_occurrence_key) where key not null | Legacy sessions remain null; no unique session constraint, allowing multiple safe catch-up attempts; no automatic historical backfill |
| power_custom_plans | nullable plan_family_id uuid and supersedes_plan_id uuid; index on (owner_id, plan_family_id, version) | Existing plans are their own family when family is null; new immutable versions use new row IDs and explicit lineage; existing assignments unchanged |
| power_custom_workouts, power_custom_plans, power_custom_sessions | server-maintained revision bigint default 1, revision increment on change; additive read/conditional update path using expected revision | Keep existing timestamp fields; clients must read and retain revision. Existing direct writers still work in compatibility mode; enforce expected revision only after old-client coexistence testing and release authorization |
| new power_custom_occurrence_set_states | assignment ID, occurrence key, stable prescription slot/set key, assignee ID, status open/completed/excused, warm-up flag, optional source_session_id, revision, updated_at; unique (assignment_id, occurrence_key, slot_key) | RLS restricts reads to assigned user or assigning Custom owner; write only assigned user with matching active assignment. No migration of ambiguous legacy results. Completion links to source session/set; no duplicate credit |

Occurrence key is deterministic from pinned assignment UUID, week number and immutable workout ordinal in the pinned week. Slot key includes exercise ordinal and planned set/round ordinal within the immutable occurrence. Snapshot exercise IDs are useful but not authoritative for repeated templates or missing legacy IDs. No automatic reassignment or overwrite of historical workout snapshots. If the schedule is intentionally changed, make a new plan row/version and create a new assignment or explicit approved future-only transition; never silently change already logged occurrences.

Completion rules: completed and excused are distinct; reopened becomes open and never deletes historical actuals; canceled sessions retain actuals but contribute no set credit to progression. Catch-up credit belongs to original occurrence/slot and cannot be counted twice. Show both scheduled completion (completed/planned) and excuse-adjusted adherence (completed/(planned minus excused)), with zero denominator shown as not applicable. Warm-up sets excluded from working-set weight progression; retain their logs. Conflicts and legacy unlinked records stay visible and unresolved until explicit review.

## Approval boundary and rollout sequence

1. Approve only creation/use of an isolated test database or equivalent local Postgres schema with synthetic user, assignment, plan and session fixtures. No production database approval is implied.
2. Generate the exact migration/RPC and RLS diff against verified schema; do not modify auth.users, memberships, original Power Builder tables, existing grants on unrelated tables, existing assignments or workout histories. Use least-privilege SECURITY INVOKER RPCs; RLS policies must validate membership and matching assignment identity, not trust user-supplied IDs. If a privileged function is necessary, review it separately.
3. Rehearse migrations and rollback with old/new iOS and web clients; verify new columns and policies, duplicate occurrence/catch-up, cross-account denial, self-assignment, immutable pinned plan, revision conflict, legacy compatibility, no old-client overwrite of protected records, and backup recovery. Test fixtures only. Do not claim enforcement during compatibility mode.
4. Present exact SQL, destructive/compatibility implications, test evidence, and production rollback for explicit production database approval. Take a scoped verified backup using an approved mechanism before any production DDL.
5. Deployment is a separate approval: coordinated iOS/web release, then assess any final server write-enforcement step with its own compatibility/rollback approval. No TestFlight or GitHub Pages releases from remediation branches.

Rollback before production: discard isolated synthetic database. If additive production changes are later approved and deployed, rollback app code to prior main SHAs and disable new enforcement only via approved migration; keep any new metadata/sidecar rows until reviewed, never drop data automatically. A destructive rollback or legacy-log backfill requires separate explicit approval.

## Recovery/export instructions (client features)

Account → Export my backup creates local JSON for the signed-in account. Store privately; it contains training history and notes. Other participant sessions, roster, invitation emails, tokens and original-app history are excluded. Unattributed legacy sessions are counted but not exported because ownership could not be confirmed. Assignment data limited to self-assigned rows; pending actions for other users deliberately excluded. Web/native envelopes differ and are versioned. A backup reflects the device's current cache; sync where possible before exporting. If offline, keep the device copy. Do not import this backup through the normal workout importer or automatically merge it into a live account. In a recovery case inspect version/account ID and record identities on an isolated fixture, compare with the cloud copy, and obtain approval of a per-record recovery diff. Tests cover synthetic JSON round-trip and isolation on web; native File Exporter device verification is pending.

## Remaining gates

Full cross-device session conflicts, validated catalog integration (separate approved migration), scheduled occurrence persistence, plan version editing and assignment transitions, weekly completion/catch-up, and final analytics depend on the approved data contract. Exact Concept 3 frame comparison still requires the actual Figma/Penpot source or export; recovered colors alone are insufficient for exact implementation. No global account deletion or shared authentication changes are included. Live Activity entitlement and distribution are deferred until explicitly approved where required.
