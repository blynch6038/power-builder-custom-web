# Power Builder Custom backend

Power Builder Custom reuses the Power Builder Supabase Auth project but stores its own data in `public.power_custom_*` tables. It does not read or write the existing Power Builder training tables.

## Access model

- `power_custom_memberships` identifies app members. New Supabase invitees are provisioned by an auth trigger; Brandon is the only owner. Cole is provisioned as a member.
- Members can read and change their own workout library and plans.
- Only the owner can create assignments. Each assignment stores an immutable plan snapshot and version.
- Participants can read and log sessions only for assignments addressed to them. The assigning owner can read results only through those assignments.
- Session prescription, participant, and assignment identity cannot be changed after a session is created.
- Public registration is not used. Invitations go through the authenticated `power-custom-invite` Edge Function; it checks the caller's owner role before using Auth Admin.

## Offline and sync behavior

The web app keeps a user-scoped local copy in local storage. The iOS app keeps a user-scoped local copy in `UserDefaults`. Workout edits, imported plans, assignment requests, workout logs, invitation requests, and paused session entries stay on the device while offline. When connectivity returns, the client sends pending writes using stable UUIDs, then refreshes the permitted cloud rows. The PWA caches the current app shell. Progress while offline is based on the last synced copy.

Cloud sync uses authenticated Supabase requests and RLS. The publishable key is safe for clients because every table is protected by RLS. The service role key exists only in Edge Function runtime configuration and is never bundled in the app.

## Deployments

Database changes live in `supabase/migrations`. The current live schema was applied through `202612130005_power_custom_foreign_key_indexes.sql`. The invitation function source lives in `supabase/functions/power-custom-invite/` and is deployed to the shared Supabase project.

The owner-check helper is kept in the non-API `power_custom_private` schema. Its execute grant is used by RLS only; PostgREST does not expose that schema.
