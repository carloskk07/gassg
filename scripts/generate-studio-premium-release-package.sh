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
sources=(
 scripts/studio-premium-ledger-candidate.sql
 scripts/studio-premium-guarded-intent-candidate.sql
 scripts/studio-premium-receipt-bridge-candidate.sql
 scripts/studio-extra-projects-candidate.sql
 scripts/studio-premium-net-candidate.sql
 scripts/studio-premium-realization-candidate.sql
 scripts/studio-premium-network-source-candidate.sql
 scripts/studio-premium-network-pool-candidate.sql
 scripts/studio-premium-direct-recurring-candidate.sql
 scripts/studio-premium-admin-candidate.sql
 scripts/studio-premium-member-statement-candidate.sql
 scripts/studio-premium-benefit-recheck-candidate.sql
 scripts/studio-premium-reconcile-page-candidate.sql
 scripts/studio-premium-reconcile-cursor-candidate.sql
 scripts/studio-premium-release-backup-candidate.sql
 scripts/studio-premium-release-intent-fence-candidate.sql
)
{
 printf '%s\n' '-- PREPARATION ONLY: not approved for hosted installation or activation.'
 for source in "${sources[@]}"; do
  cat "$source"
  # Match the historical generator: separator only BETWEEN SQL modules.
  if [[ "$source" != "${sources[${#sources[@]}-1]}" ]]; then printf '\n'; fi
 done
} > "$file"
# The tested candidate must remain byte-identical through packaging.
package_sha="$(sha256sum "$file" | cut -d ' ' -f 1)"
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
out=test-results/studio-premium-release-package
test ! -e "$out"
mkdir -p "$out"
cp "$file" "$out/"
test "$(sha256sum "$out/$(basename "$file")" | cut -d ' ' -f 1)" = "$package_sha"
(cd "$out" && sha256sum *.sql > SHA256SUMS && sha256sum --check SHA256SUMS)
# Record the actual tested checkout (PR merge SHA can differ from PR head).
# This is evidence of a closed disposable candidate, never approval to install.
sha256sum "${sources[@]}" > "$out/SOURCE-SHA256SUMS"
python3 - "$out" "$(basename "$file")" "$package_sha" "$(git rev-parse HEAD)" <<'PY'
import json, os, pathlib, re, sys
out, name, digest, commit = sys.argv[1:]
assert re.fullmatch(r"[0-9a-f]{40}", commit)
assert re.fullmatch(r"[0-9a-f]{64}", digest)
assert re.fullmatch(r"[0-9]{14}_studio_premium_release_v1[.]sql", name)
assert os.environ.get("GITHUB_SHA") == commit
manifest = {
    "format": "studio-premium-release-candidate-v1",
    "installationAuthorized": False,
    "commercialActivationAuthorized": False,
    "testScope": "disposable-postgres-rollback",
    "repository": os.environ.get("GITHUB_REPOSITORY"),
    "commit": commit,
    "workflowRun": os.environ.get("GITHUB_RUN_ID"),
    "workflowAttempt": os.environ.get("GITHUB_RUN_ATTEMPT"),
    "file": name,
    "sha256": digest,
    "sourceChecksums": "SOURCE-SHA256SUMS",
}
(pathlib.Path(out) / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
PY
cat test-results/studio-premium-release-package/SHA256SUMS
echo "STUDIO_PREMIUM_RELEASE_PACKAGE_GENERATED=$(basename "$file")"
