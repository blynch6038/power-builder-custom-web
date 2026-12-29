# Synthetic authentication rehearsal

This directory runs a disposable, loopback-only PostgreSQL, Supabase Auth (GoTrue), and PostgREST stack. All users and exercise rows are synthetic. No production URL, key, backup, migration, or private repository source is included. A minimal test schema exercises the public API contract; it is not the hardened production candidate schema (that exact schema was rehearsed separately).

The public web workflow uses standard Ubuntu GitHub Actions and both public web catalog adapters. It is branch-restricted with read-only permissions. It does not publish, upload build artifacts, or deploy.

## Local native transport test (Mac with Xcode, Docker Compose, Node 24, Python 3 and OpenSSL)
Check out each existing feature/shared-catalog-rehearsal branch in a separate working directory. Keep the private iOS checkouts local. Supply **absolute paths** to both web catalog adapters and both native SharedCatalog.swift files. From the Custom web feature branch:

```bash
export PB_ORIGINAL_ADAPTER="/absolute/original-web/src/catalog-client.mjs"
export PB_CUSTOM_ADAPTER="$PWD/catalog-client.mjs"
export PB_ORIGINAL_SWIFT="/absolute/original-ios/PowerBuilder/SharedCatalog.swift"
export PB_CUSTOM_SWIFT="/absolute/custom-ios/apps/ios/PowerBuilderCustom/SharedCatalog.swift"
export PB_NATIVE_RUN=1
bash catalog-auth-rehearsal/run.sh
```

The harness aborts if any required loopback port is occupied, creates a randomly named Compose project, generates temporary credentials, tests both real web SDK paths and (when requested) compiles each existing native catalog source with an independent Swift test executable. No app is installed or signed. The native smoke test uses actual URLSession against Auth and PostgREST, not mocked responses. It does not validate the full native sign-in UI, GitHub OAuth, app workout sync, or TestFlight. The stack and temporary credentials are removed on exit; existing containers are not touched.
