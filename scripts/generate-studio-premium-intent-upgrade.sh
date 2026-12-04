#!/usr/bin/env bash
set -euo pipefail
test "${CI:-}" = true
test "${TAMAO_DISPOSABLE_PREMIUM_PACKAGE:-}" = 1
test -z "${SUPABASE_ACCESS_TOKEN:-}"
test -z "${SUPABASE_DB_PASSWORD:-}"
baseline=scripts/releases/20261130151110_studio_premium_release_v1.sql
printf "%s  %s\n" 54d61ad37e20c5fcc01bbe2c994144e8c864fafb7ad39a00eccaadec55b18fdf "$baseline" | sha256sum --check
supabase migration new --help >/dev/null
supabase migration new studio_premium_intent_upgrade_v1
mapfile -t files < <(find supabase/migrations -maxdepth 1 -type f -name "*_studio_premium_intent_upgrade_v1.sql")
test "${#files[@]}" = 1
file="${files[0]}"
work="$(mktemp -d)"
trap 'rm -f "$file"; rm -rf "$work"' EXIT
sources=(scripts/studio-premium-intent-upgrade-preflight-candidate.sql scripts/studio-premium-guarded-intent-candidate.sql scripts/studio-premium-release-intent-fence-candidate.sql tests/sql/studio-premium-release-package-candidate.sql)
{
 printf "%s\n" "-- CANDIDATE ONLY: incremental upgrade of existing Studio baseline. Single transaction required. Not authorized for hosted installation."
 for source in "${sources[@]}"; do cat "$source"; printf "\n"; done
} > "$file"
digest="$(sha256sum "$file" | cut -d " " -f 1)"
psql_local(){ PGPASSWORD=postgres psql --host=127.0.0.1 --port=54322 --username=postgres --dbname=postgres --no-psqlrc -v ON_ERROR_STOP=1 "$@"; }
# Recreate the permanent HISTORICAL release, not the new full package.
# Each run is rolled back; connection exit also rolls back failed assertions.
bootstrap(){
 printf "%s\n" "begin;"
 cat <<'SQL'
do $roles$ begin
 if not exists(select 1 from pg_roles where rolname='tamao_backup') then create role tamao_backup nologin;end if;
 if not exists(select 1 from pg_roles where rolname='supabase_read_only_user') then create role supabase_read_only_user nologin;end if;
end $roles$;
SQL
 printf "\\i %s\n" "$baseline"
}
{ bootstrap; printf "\\i %s\n" "$file"; printf "%s\n" "\\i tests/sql/studio-premium-realization-candidate.sql" "rollback;"; } | psql_local
# Negative cases: preflight must reject open controls and prior/partial upgrade.
for scenario in open partial; do
 if [[ "$scenario" = open ]]; then
  change="update public.studio_premium_controls_candidate_v1 set checkout_enabled=true;"
  expected=STUDIO_UPGRADE_GATE_OPEN
 else
  change="create schema studio_premium_intent_private;"
  expected=STUDIO_UPGRADE_ALREADY_OR_PARTIAL
 fi
 if { bootstrap; printf "%s\n" "$change"; printf "\\i %s\n" "$file"; printf "%s\n" "rollback;"; } | psql_local >"$work/$scenario.log" 2>&1; then
  echo "STUDIO_UPGRADE_NEGATIVE_TEST_FAILED: $scenario"; exit 1
 fi
 grep -F "$expected" "$work/$scenario.log" >/dev/null
done
out=test-results/studio-premium-intent-upgrade
test ! -e "$out"
mkdir -p "$out"
cp "$file" "$out/"
test "$(sha256sum "$out/$(basename "$file")" | cut -d " " -f 1)" = "$digest"
(cd "$out" && sha256sum *.sql > SHA256SUMS && sha256sum --check SHA256SUMS)
sha256sum "$baseline" "${sources[@]}" > "$out/SOURCE-SHA256SUMS"
python3 - "$out" "$(basename "$file")" "$digest" "$(git rev-parse HEAD)" <<'PY'
import json,os,pathlib,re,sys
out,name,digest,commit=sys.argv[1:]
assert re.fullmatch(r"[0-9]{14}_studio_premium_intent_upgrade_v1[.]sql",name)
assert re.fullmatch(r"[0-9a-f]{64}",digest) and re.fullmatch(r"[0-9a-f]{40}",commit)
assert os.environ.get("GITHUB_SHA")==commit
manifest=dict(format="studio-premium-intent-upgrade-candidate-v1",installationAuthorized=False,commercialActivationAuthorized=False,baselineHostedVersion="20261130152515",baselineSource="scripts/releases/20261130151110_studio_premium_release_v1.sql",testScope="historical-baseline-disposable-rollback",commit=commit,workflowRun=os.environ.get("GITHUB_RUN_ID"),workflowAttempt=os.environ.get("GITHUB_RUN_ATTEMPT"),file=name,sha256=digest)
(pathlib.Path(out)/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
PY
echo "STUDIO_INTENT_INCREMENTAL_UPGRADE_OK: historical baseline, exact candidate, ACL, realization regressions, open and partial rejection"
