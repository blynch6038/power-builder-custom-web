# Power Builder Custom — Web

The web app is a local-first workout planner for the Golf and AB templates, custom workouts, reviewable JSON/text imports, multiweek plans, assignments, workout sessions, and progress.

## Accounts and invitations

Sign-in reuses Power Builder's Supabase Auth project. Public sign-up is disabled. Brandon is the app owner and can invite additional members from the Account menu; Cole and invited members use their existing Power Builder credentials. Invitations are checked by an authenticated Supabase Edge Function. The client contains only the publishable key; the service-role key stays in the Edge Function runtime.

## Data and sync

The app stores a user-scoped offline copy in the browser and syncs to dedicated `power_custom_*` tables when connected. The database keeps Power Builder Custom data separate from the Power Builder tracker. Row-level security limits access to each member's own workouts and plans, assigned plans, and sessions attached to those assignments. Plan assignments pin an immutable version snapshot. The owner can review completion and set results only for assigned plans.

The PWA caches its shell. Pending workout edits, plans, assignments, session results, and invitations sync on reconnect. Offline progress shows the last cached copy.

## Run locally

Serve this folder over HTTP—for example:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. Add the local URL to the Supabase Auth redirect allowlist if using password setup or invite links locally.

## Deployment

GitHub Pages publishes the static app through `.github/workflows/static.yml`. Database migrations and the Edge Function source are in `supabase/`.
