#!/usr/bin/env bash
set -euo pipefail
test "${CI:-}" = true
test "${TAMAO_DISPOSABLE_BUNDLE_PACKAGE:-}" = 1
test -z "${SUPABASE_ACCESS_TOKEN:-}"
test -z "${SUPABASE_DB_PASSWORD:-}"
sources=(
 scripts/studio-bundle-install-preflight-candidate.sql
 scripts/studio-bundle-intent-candidate.sql
 scripts/studio-bundle-acceptance-candidate.sql
 scripts/studio-bundle-pix-claim-candidate.sql
 scripts/studio-bundle-payment-binding-candidate.sql
 scripts/studio-bundle-delivery-candidate.sql
 scripts/studio-bundle-settlement-candidate.sql
 scripts/studio-bundle-install-postcheck-candidate.sql
)
supabase migration new studio_bundle_closed_v1
mapfile -t files < <(find supabase/migrations -maxdepth 1 -type f -name '*_studio_bundle_closed_v1.sql')
test "${#files[@]}" = 1
file="${files[0]}"
work="$(mktemp -d)"
trap 'rm -f "$file"; rm -rf "$work"' EXIT
{
 printf '%s\n' '-- CANDIDATE: transaction required; no commercial activation or hosted installation authorized.'
 for source in "${sources[@]}"; do cat "$source"; printf '\n'; done
} > "$file"
psql_local(){ PGPASSWORD=postgres psql --host=127.0.0.1 --port=54322 --username=postgres --dbname=postgres --no-psqlrc -v ON_ERROR_STOP=1 "$@"; }
bootstrap(){
 printf '%s\n' 'begin;'
 cat <<'SQL'
do $roles$ begin
 if not exists(select 1 from pg_roles where rolname='tamao_backup') then create role tamao_backup nologin;end if;
 if not exists(select 1 from pg_roles where rolname='supabase_read_only_user') then create role supabase_read_only_user nologin;end if;
end $roles$;
SQL
}
# Verify the exact package on the disposable baseline, then roll it back.
{ bootstrap; printf '\\i %s\n' "$file"; printf '%s\n' 'rollback;'; } | psql_local
# Partial and duplicate installations must fail without replacing any object.
if { bootstrap; printf '%s\n' 'create table public.studio_bundle_intents_candidate_v1(id uuid);'; printf '\\i %s\n' "$file"; printf '%s\n' 'rollback;'; } | psql_local >"$work/partial.log" 2>&1; then
 echo 'UNEXPECTED_BUNDLE_PARTIAL_INSTALL'; exit 1
fi
grep -F BUNDLE_INSTALL_ALREADY_PRESENT_OR_PARTIAL "$work/partial.log" >/dev/null
if { bootstrap; printf '\\i %s\n' "$file" "$file"; printf '%s\n' 'rollback;'; } | psql_local >"$work/reapply.log" 2>&1; then
 echo 'UNEXPECTED_BUNDLE_REAPPLY'; exit 1
fi
grep -F BUNDLE_INSTALL_ALREADY_PRESENT_OR_PARTIAL "$work/reapply.log" >/dev/null
out=test-results/studio-bundle-closed
test ! -e "$out"
mkdir -p "$out"
cp "$file" "$out/"
(cd "$out" && sha256sum *.sql > SHA256SUMS && sha256sum --check SHA256SUMS)
sha256sum "${sources[@]}" > "$out/SOURCE-SHA256SUMS"
printf '%s\n' 'STUDIO_BUNDLE_CLOSED_INSTALL_OK: exact package, empty ledger, closed gates, backup ACL and partial/reapply rejection; no hosted writes'
