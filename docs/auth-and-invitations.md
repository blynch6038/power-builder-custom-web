# Authentication and invitations

Power Builder Custom reuses the Power Builder Supabase Auth project. Public sign-up stays disabled. Brandon is the only app owner. Cole and invited users sign in with the same email and password used for Power Builder.

## Redirect URL

Supabase Dashboard → Authentication → URL Configuration must allow:

`https://blynch6038.github.io/power-builder-custom-web/`

The web and iOS clients use this URL for password setup and reset links.

## Invite users

Brandon opens the Account menu in the web app and enters the invitee's email. The authenticated `power-custom-invite` Edge Function checks that the caller has the owner role, then sends a Supabase Auth invitation. If the person already has a Power Builder account, the function grants Custom membership without creating a second account. The invitee can then use the existing credentials.

New invitees are automatically provisioned as Custom members when Supabase creates their Auth user. Membership roles are not writable from either client. Never put the Supabase service-role key in a client or repository.

## Data boundaries

Power Builder Custom uses dedicated `power_custom_*` tables in the shared Supabase project. Its app data stays separate from Power Builder's fixed training program. Row-level security scopes private workouts/history to their owner and exposes assigned-plan progress only to the participant and assigning owner.
