#!/usr/bin/env bash
# Full app test against a fresh local database and a local server. Never touches live data.
# Needs: npm install, Python 3 with playwright (pip install playwright && playwright install chromium)
set -euo pipefail
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false
STATE=.wrangler/e2e-state
rm -rf "$STATE"
npx vite build --sourcemap >/dev/null && npx tsc -p tsconfig.app.json --noEmit
npx wrangler d1 migrations apply sahaj-db --local --persist-to "$STATE" >/dev/null
SQL=$(node scripts/create-user.mjs owner@test.dev "Dr. Test Physio" "Test Clinic" temp-pass-0000 2>/dev/null | sed 's/"reg":""}/"reg":"","referrers":["Manipal Hospital, Ghaziabad"],"sheetLang":"en"}/')
npx wrangler d1 execute sahaj-db --local --persist-to "$STATE" --command "$SQL" >/dev/null
ADMIN_SQL=$(node scripts/create-user.mjs admin@test.dev "Sahaj Admin" "Sahaj HQ" temp-pass-0000 --admin 2>/dev/null)
npx wrangler d1 execute sahaj-db --local --persist-to "$STATE" --command "$ADMIN_SQL" >/dev/null
npx wrangler dev --local --persist-to "$STATE" --port 8799 --ip 127.0.0.1 >/tmp/sahaj-e2e-server.log 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; pkill -f "persist-to $STATE" 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -sf http://localhost:8799/api/health >/dev/null && break; sleep 1; done
[ "${ONLY:-}" = plans ] || python3 tests/e2e_full.py http://localhost:8799 owner@test.dev temp-pass-0000
python3 tests/e2e_plans.py http://localhost:8799 admin@test.dev temp-pass-0000
