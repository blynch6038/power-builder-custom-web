# Power Builder Custom — Web

The web version of Power Builder Custom. It includes the preloaded Golf and AB workouts, workout creation and import, set-by-set session logging, and progress history.

## Run locally

Serve this folder over HTTP—for example:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. The app stores workout data in this browser’s local storage. User accounts, invitations, cloud sync, and shared progress are not connected yet.

## Deployment

GitHub Pages publishes the site from the `main` branch using the workflow in `.github/workflows/deploy.yml`.
