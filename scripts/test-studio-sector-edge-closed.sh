#!/usr/bin/env bash
set -euo pipefail
test "${CI:-}" = true
test "${TAMAO_DISPOSABLE_SECTOR_EDGE_PACKAGE:-}" = 1
test -z "${SUPABASE_ACCESS_TOKEN:-}"
test -z "${SUPABASE_DB_PASSWORD:-}"
root="$(pwd)/test-results/studio-sector-edge-closed"
(cd "$root" && sha256sum --check SHA256SUMS)
cd "$root/source"
# Even with all other flags on, an explicit route stop must win.
# These are non-secret local fixtures; no external runtime network permitted.
export SUPABASE_URL=http://127.0.0.1:9
export SUPABASE_ANON_KEY=fixture-anon-not-a-secret
export SUPABASE_SERVICE_ROLE_KEY=fixture-service-not-a-secret
export SUPABASE_PUBLISHABLE_KEYS='{}' SUPABASE_SECRET_KEYS='{}'
export STUDIO_SECTOR_COMMERCE_ROUTE_ENABLED=false STUDIO_SECTOR_SALES_ENABLED=true STUDIO_SECTOR_FULFILLMENT_ENABLED=true
log="$(mktemp)"
deno run --no-check --allow-env --allow-net=0.0.0.0:8000 supabase/functions/studio-sector-commerce/index.ts >"$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; rm -f "$log"' EXIT
ready=0
for i in $(seq 1 40); do
 if ! kill -0 "$pid" 2>/dev/null; then cat "$log"; exit 1; fi
 if [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:8000/ || true)" = 405 ]]; then ready=1; break; fi
 sleep 1
done
test "$ready" = 1
for action in catalog intent request recover deliver download history; do
 code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H 'Content-Type: application/json' -H 'Origin: https://tamao.com.br' -H 'Authorization: Bearer fixture' --data "{\"action\":\"$action\"}" http://127.0.0.1:8000/)"
 test "$code" = 503
done
test "$(curl -s -o /dev/null -w '%{http_code}' -X OPTIONS -H 'Origin: https://tamao.com.br' http://127.0.0.1:8000/)" = 204
test "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://foreign.invalid' http://127.0.0.1:8000/)" = 403
kill "$pid"
wait "$pid" || true
unset STUDIO_SECTOR_COMMERCE_ROUTE_ENABLED
deno run --no-check --allow-env --allow-net=0.0.0.0:8000 supabase/functions/studio-sector-commerce/index.ts >"$log" 2>&1 &
pid=$!
ready=0
for i in $(seq 1 40); do
 if ! kill -0 "$pid" 2>/dev/null; then cat "$log"; exit 1; fi
 if [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:8000/ || true)" = 405 ]]; then ready=1; break; fi
 sleep 1
done
test "$ready" = 1
for action in catalog intent request recover deliver download history order-terms; do
 test "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H 'Content-Type: application/json' -H 'Origin: https://tamao.com.br' --data "{\"action\":\"$action\"}" http://127.0.0.1:8000/)" = 401
done
echo 'STUDIO_SECTOR_EDGE_CLOSED_HTTP_OK: explicit stop and authenticated release verified without network'
