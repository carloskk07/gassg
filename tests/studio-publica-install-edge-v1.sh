#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
pid=''
cleanup() {
  if [[ -n $pid ]]; then kill "$pid" 2>/dev/null || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
for entry in studio-publica studio-publica-recovery; do
  dest="$tmp/$entry"
  mkdir "$dest"
  node scripts/studio-publica-edge-v1.mjs "$entry" > "$dest.json"
  sha256sum "$dest.json"
  node --input-type=module - "$dest" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dest=process.argv[2];
const payload=JSON.parse(readFileSync(dest+'.json','utf8'));
assert.equal(payload.entrypoint_path,'index.ts');
for(const file of payload.files){
 assert.match(file.name,/^[\w-]+\.(ts|m?js)$/);
 writeFileSync(dest+'/'+file.name,file.content,{flag:'wx'});
}
JS
  deno check --no-config --no-lock "$dest/index.ts"
  # Serve only with fixture settings. No outbound network permission.
  SUPABASE_URL=https://fixture.invalid SUPABASE_ANON_KEY=fixture-public SUPABASE_SERVICE_ROLE_KEY=fixture-secret \
    STUDIO_PUBLICA_ROUTE_ENABLED=false STUDIO_PUBLICA_SALES_ENABLED=false STUDIO_PUBLICA_RECOVERY_ENABLED=false \
    deno run --no-config --no-lock --cached-only --allow-env --allow-net=0.0.0.0:8000 "$dest/index.ts" &
  pid=$!
  for i in {1..60}; do
    kill -0 "$pid"
    if curl --silent --max-time 2 -o /dev/null http://127.0.0.1:8000/; then break; fi
    sleep 0.25
  done
  code=$(curl --silent --show-error --max-time 4 -X POST -D "$dest/headers" -o "$dest/body" -w '%{http_code}' \
    -H "X-Tamao-Publica-Ticket: $(printf '%064d' 0)" -H 'Content-Type: application/json' --data '{}' http://127.0.0.1:8000/)
  [[ $code == 503 ]]
  grep -iq '^cache-control: no-store' "$dest/headers"
  if [[ $entry == studio-publica ]]; then
    grep -Fxq '{"error":"UNAVAILABLE"}' "$dest/body"
  else
    grep -Fxq '{"ok":false,"newChargesCreated":0}' "$dest/body"
  fi
  kill "$pid"
  wait "$pid" || true
  pid=''
  echo "PUBLICA_EDGE_CLOSED_OK $entry"
done
