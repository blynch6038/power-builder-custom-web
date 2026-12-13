# Power Builder Custom — Web

The web app includes the preloaded Golf and AB workouts, workout creation and import, set-by-set session logging, and progress history.

## Accounts and invitations

Sign-in uses the existing Power Builder Supabase Auth project. Access is invitation-only; there is no public sign-up form. Invite people from Supabase Dashboard → Authentication → Users and send the invite to this app’s URL:

`https://blynch6038.github.io/power-builder-custom-web/`

The same invited email and password can be used in Power Builder and Power Builder Custom. The iOS app sends password setup/reset links to this web app. Workout data is stored locally in the browser under the signed-in user ID. Cross-device sync and shared progress are not part of this login change.

The browser app uses a Supabase publishable key, which is designed for client-side use. Never add a service-role key to this public repository.

## Run locally

Serve this folder over HTTP—for example:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. For password links during local development, add the local URL to the Supabase Auth redirect allowlist.

## Deployment

GitHub Pages publishes the static app through the GitHub Actions workflow in `.github/workflows/static.yml`.
