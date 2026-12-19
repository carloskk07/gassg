#!/usr/bin/env bash
set -euo pipefail
test "${CI:-}" = true
test "${TAMAO_DISPOSABLE_SECTOR_RECOVERY_PACKAGE:-}" = 1
test -z "${SUPABASE_ACCESS_TOKEN:-}"
test -z "${SUPABASE_DB_PASSWORD:-}"
baseline=scripts/releases/20261130151110_studio_premium_release_v1.sql
upgrade=scripts/releases/20261204121906_studio_premium_intent_upgrade_v1.sql
sector_sources=(scripts/studio-sector-install-preflight-candidate.sql scripts/studio-sector-commercial-intent-candidate.sql scripts/studio-sector-install-postcheck-candidate.sql)
delivery_sources=(scripts/studio-sector-delivery-install-preflight-candidate.sql scripts/studio-sector-pix-claim-candidate.sql scripts/studio-sector-package-delivery-candidate.sql scripts/studio-sector-delivery-install-postcheck-candidate.sql)
sources=(scripts/studio-sector-recovery-install-preflight-candidate.sql scripts/studio-sector-package-recovery-candidate.sql scripts/studio-sector-recovery-install-postcheck-candidate.sql)
supabase migration new studio_sector_recovery_v1
mapfile -t files < <(find supabase/migrations -maxdepth 1 -type f -name '*_studio_sector_recovery_v1.sql')
test "${#files[@]}" = 1
file="${files[0]}"
work="$(mktemp -d)"
trap 'rm -f "$file"; rm -rf "$work"' EXIT
{ printf '%s\n' '-- CANDIDATE ONLY: closed installation; not authorization for commercial activation.'; for source in "${sources[@]}"; do cat "$source"; printf '\n'; done; } > "$file"
psql_local(){ PGPASSWORD=postgres psql --host=127.0.0.1 --port=54322 --username=postgres --dbname=postgres --no-psqlrc -v ON_ERROR_STOP=1 "$@"; }
bootstrap(){
 printf '%s\n' 'begin;'
 cat <<'SQL'
do $roles$ begin
 if not exists(select 1 from pg_roles where rolname='tamao_backup') then create role tamao_backup nologin;end if;
 if not exists(select 1 from pg_roles where rolname='supabase_read_only_user') then create role supabase_read_only_user nologin;end if;
end $roles$;
SQL
 printf '\\i %s\n' "$baseline" "$upgrade" "${sector_sources[@]}" "${delivery_sources[@]}"
}
# Same package bytes and historical baseline; all changes roll back.
{ bootstrap; printf '\\i %s\n' "$file"; printf '%s\n' 'rollback;'; } | psql_local
for scenario in open partial; do
 if [[ "$scenario" = open ]]; then
  change="update public.studio_sector_intent_control_candidate_v1 set enabled=true;"
  expected=SECTOR_RECOVERY_INSTALL_GATE_OPEN
 else
  change="alter table public.studio_sector_intent_control_candidate_v1 add column recovery_ready boolean not null default false;"
  expected=SECTOR_RECOVERY_INSTALL_PARTIAL
 fi
 if { bootstrap; printf '%s\n' "$change"; printf '\\i %s\n' "$file"; printf '%s\n' 'rollback;'; } | psql_local >"$work/$scenario.log" 2>&1; then
  echo "UNEXPECTED_INSTALL_SUCCESS: $scenario"; exit 1
 fi
 grep -F "$expected" "$work/$scenario.log" >/dev/null
done
out=test-results/studio-sector-recovery
test ! -e "$out"
mkdir -p "$out"
cp "$file" "$out/"
(cd "$out" && sha256sum *.sql > SHA256SUMS && sha256sum --check SHA256SUMS)
sha256sum "$baseline" "$upgrade" "${sector_sources[@]}" "${delivery_sources[@]}" "${sources[@]}" > "$out/SOURCE-SHA256SUMS"
printf '%s\n' 'STUDIO_SECTOR_RECOVERY_INSTALL_PACKAGE_OK: historical baseline, closed install, ACL and negative cases; no hosted changes'
