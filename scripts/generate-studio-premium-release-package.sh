#!/usr/bin/env bash
set -euo pipefail
test "${CI:-}" = true
test "${TAMAO_DISPOSABLE_PREMIUM_PACKAGE:-}" = 1
test -z "${SUPABASE_ACCESS_TOKEN:-}"
test -z "${SUPABASE_DB_PASSWORD:-}"
# Generate the name using pinned CLI; no hand-written migration timestamp.
supabase migration new --help >/dev/null
supabase migration new studio_premium_release_v1
mapfile -t files < <(find supabase/migrations -maxdepth 1 -type f -name '*_studio_premium_release_v1.sql')
test "${#files[@]}" = 1
file="${files[0]}"
trap 'rm -f "$file"' EXIT
{
 printf '%s\n' '-- PREPARATION ONLY: not approved for hosted installation or activation.'
 cat scripts/studio-premium-ledger-candidate.sql
 printf '\n'
 cat scripts/studio-premium-guarded-intent-candidate.sql
 printf '\n'
 cat scripts/studio-premium-receipt-bridge-candidate.sql
 printf '\n'
 cat scripts/studio-extra-projects-candidate.sql
 printf '\n'
 cat scripts/studio-premium-net-candidate.sql
 printf '\n'
 cat scripts/studio-premium-realization-candidate.sql
 printf '\n'
 cat scripts/studio-premium-network-source-candidate.sql
 printf '\n'
 cat scripts/studio-premium-network-pool-candidate.sql
 printf '\n'
 cat scripts/studio-premium-direct-recurring-candidate.sql
 printf '\n'
 cat scripts/studio-premium-admin-candidate.sql
 printf '\n'
 cat scripts/studio-premium-member-statement-candidate.sql
 printf '\n'
 cat scripts/studio-premium-benefit-recheck-candidate.sql
 printf '\n'
 cat scripts/studio-premium-reconcile-page-candidate.sql
 printf '\n'
 cat scripts/studio-premium-reconcile-cursor-candidate.sql
 printf '\n'
 cat scripts/studio-premium-release-backup-candidate.sql
 printf '\n'
 cat scripts/studio-premium-release-intent-fence-candidate.sql
} > "$file"
# Test exact bytes without persisting the migration or any fixture role.
PGPASSWORD=postgres psql --host=127.0.0.1 --port=54322 --username=postgres --dbname=postgres --no-psqlrc -v ON_ERROR_STOP=1 <<SQL
begin;
do \$roles\$
begin
 if not exists(select 1 from pg_roles where rolname='tamao_backup') then create role tamao_backup nologin; end if;
 if not exists(select 1 from pg_roles where rolname='supabase_read_only_user') then create role supabase_read_only_user nologin; end if;
end \$roles\$;
\i $file
\i tests/sql/studio-premium-release-package-candidate.sql
\i tests/sql/studio-premium-realization-candidate.sql
rollback;
SQL
mkdir -p test-results/studio-premium-release-package
cp "$file" test-results/studio-premium-release-package/
(cd test-results/studio-premium-release-package && sha256sum *.sql > SHA256SUMS)
cat test-results/studio-premium-release-package/SHA256SUMS
echo "STUDIO_PREMIUM_RELEASE_PACKAGE_GENERATED=$(basename "$file")"
