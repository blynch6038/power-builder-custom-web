#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
here="$PWD"
export PB_FIXTURE_PROJECT="pbauthfixture$(python3 -c 'import secrets; print(secrets.token_hex(6))')"
export PB_COMPOSE_FILE="$here/compose.yml"
export PB_DB_PASSWORD="$(openssl rand -hex 24)"
export PB_API_PASSWORD="$(openssl rand -hex 24)"
export PB_JWT_SECRET="$(openssl rand -hex 32)"
if [ "${GITHUB_ACTIONS:-}" = true ]; then
 printf "::add-mask::%s\n" "$PB_DB_PASSWORD" "$PB_API_PASSWORD" "$PB_JWT_SECRET"
fi
tmp="$(mktemp -d)"
gateway_pid=
compose=(docker compose -p "$PB_FIXTURE_PROJECT" -f "$PB_COMPOSE_FILE")
cleanup(){
 local status=$?
 if [ "$status" -ne 0 ]; then
   "${compose[@]}" logs --tail 50 auth db rest 2>&1 | grep -Ei "error|fatal|panic|SQLSTATE|failed" | cut -c1-600 || true
 fi
 if [ -n "$gateway_pid" ]; then kill "$gateway_pid" 2>/dev/null || true; fi
 "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
 rm -rf "$tmp"
}
trap cleanup EXIT
# No external endpoints or existing containers. Abort rather than reuse busy ports.
python3 - <<'PY'
import socket
for port in (19000,19001,19002):
    with socket.socket() as s:
        s.bind(('127.0.0.1',port))
PY
"${compose[@]}" up -d db
for i in $(seq 1 60); do
 if "${compose[@]}" exec -T db pg_isready -U postgres -d pb_auth_fixture >/dev/null 2>&1; then break; fi
 sleep 1
done
"${compose[@]}" exec -T db psql -X -U postgres -d pb_auth_fixture -v ON_ERROR_STOP=1 -v api_password="$PB_API_PASSWORD" < bootstrap.sql
"${compose[@]}" up -d auth
for i in $(seq 1 90); do
 if curl -fsS http://127.0.0.1:19000/health >/dev/null 2>&1; then break; fi
 if [ "$i" = 90 ]; then "${compose[@]}" logs --tail 25 auth; exit 1; fi
 sleep 2
done
"${compose[@]}" exec -T db psql -X -U postgres -d pb_auth_fixture -v ON_ERROR_STOP=1 < fixture.sql
"${compose[@]}" up -d rest
python3 gateway.py &
gateway_pid=$!
for i in $(seq 1 40); do
 if curl -fsS http://127.0.0.1:19002/auth/v1/health >/dev/null 2>&1 && [[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:19002/rest/v1/pb_catalog_channels)" =~ ^(401|403)$ ]]; then break; fi
 if [ "$i" = 40 ]; then "${compose[@]}" logs --tail 25 rest; exit 1; fi
 sleep 1
done
# SDK version is the pinned original web app dependency; install only in temporary scratch.
npm install --prefix "$tmp" --ignore-scripts --no-audit --no-fund --no-package-lock @supabase/supabase-js@2.57.0
export PB_SDK_PACKAGE="$tmp/package.json"
export PB_NATIVE_CONFIG="$tmp/native.json"
export PB_NATIVE_SCRIPT="$here/native.sh"
node test.mjs
