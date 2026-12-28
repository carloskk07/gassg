#!/usr/bin/env bash
# Run only inside the disposable Actions service, without project credentials.
set -euo pipefail
[[ $CI == true && $PUBLICA_DB_CONTAINER =~ ^[0-9a-f]{64}$ ]]
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
db() {
  local dbname=$1
  shift
  docker exec -i "$PUBLICA_DB_CONTAINER" psql -X -v ON_ERROR_STOP=1 -q -U postgres -d "$dbname" "$@"
}
for fixture in journey finance recovery; do
  db publica_stage < "tests/studio-publica-$fixture-fixture-v1.sql"
done
# Test the exact notation used for the DB limit, including punctuation in text.
sample='{"kind":"tamao.publica","version":1,"content":{"title":"São Gabriel, RS: almoço","items":[{"name":"A, B","price":"15,90"},{"name":"C","tags":[]}]}}'
js_size=$(node --input-type=module -e 'import {publicationStorageBytes as size} from "./scripts/studio-publica-document-v1.mjs"; console.log(size(JSON.parse(process.argv[1])))' "$sample")
db_size=$(db publica_stage -At -v doc="$sample" <<'SQL'
select octet_length(:'doc'::jsonb::text);
SQL
)
[[ $js_size == "$db_size" ]]
echo "PUBLICA_SIZE_OK: browser and PostgreSQL agree on $db_size stored bytes"
db publica_stage <<'SQL'
create role tamao_backup nologin bypassrls;
create role supabase_read_only_user nologin bypassrls;
grant select on public.studio_premium_orders_candidate_v1 to tamao_backup,supabase_read_only_user;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant select on tables to tamao_backup;
alter default privileges in schema public grant execute on functions to service_role;
SQL
central() {
  db publica_stage -At <<'SQL'
select md5(string_agg(pg_get_functiondef(p.oid),'' order by p.oid))
 from pg_proc p where pronamespace in ('public'::regnamespace,'studio_premium_intent_private'::regnamespace)
 and not starts_with(proname,'studio_publica_');
select md5(string_agg(pg_get_constraintdef(oid),'' order by oid))
 from pg_constraint where conname like '%product_key_check';
SQL
}
for phase in foundation bridge; do
  node scripts/studio-publica-install-v1.mjs "$phase" > "$tmp/$phase.sql"
  sha256sum "$tmp/$phase.sql"
done
before=$(central)
[[ $(grep -Ec '^[0-9a-f]{32}$' <<< "$before") == 2 ]]
db publica_stage -1 < "$tmp/foundation.sql"
[[ $before == "$(central)" ]]
if db publica_stage -1 < "$tmp/foundation.sql" 2>"$tmp/replay"; then exit 1; fi
grep -q PUBLICA_ALREADY_INSTALLED "$tmp/replay"
db publica_stage <<'SQL'
do $$ declare gate text;
begin
 foreach gate in array array['sales_enabled','finance_ready','recovery_enabled'] loop
  begin
   execute format('update public.studio_publica_control_v1 set %I=true',gate);
   raise exception 'unprotected flag %',gate;
  exception when check_violation then null;
  end;
 end loop;
end $$;
SQL
db publica_stage < tests/studio-publica-moderation-v1.sql
echo 'PUBLICA_FOUNDATION_OK: isolated, central functions and price checks intact, no duplicate or accidental activation'

# This second migration is exercised in the disposable service only.
db publica_stage -1 < "$tmp/bridge.sql"
db publica_stage -1 < scripts/studio-publica-contract-v1.sql
db publica_ci -c 'create database publica_release template publica_stage'
db publica_release < tests/studio-publica-install-launch-v1.sql
db publica_release -1 < scripts/studio-publica-start-v1.sql
expect_closed() {
  if db publica_release -1 < scripts/studio-publica-open-v1.sql 2>"$tmp/closed"; then exit 1; fi
  grep -q PUBLICA_RELEASE_NOT_READY "$tmp/closed"
}
expect_closed
db publica_release -c 'select public.studio_publica_recovery_heartbeat_v1()'
db publica_release -1 < scripts/studio-publica-open-v1.sql
expect_closed
db publica_ci -c 'create database publica_prepay template publica_release'
db publica_prepay -1 < scripts/studio-publica-prepay-v2.sql
db publica_prepay <<'SQL'
create schema extensions;
create extension pgcrypto with schema extensions;
create schema net;
create table net.fixture_requests(id bigint generated always as identity primary key,url text,headers jsonb,body jsonb);
create function net.http_post(url text,body jsonb default '{}',params jsonb default '{}',headers jsonb default '{}',timeout_milliseconds integer default 5000)
returns bigint language sql as $$
 insert into net.fixture_requests(url,headers,body) values($1,$4,$2) returning id
$$;
update public.studio_publica_control_v1 set refund_worker=true;
select public.studio_publica_dispatch_tick_v1();
do $$ declare hash text;
begin
 select encode(sha256(convert_to(headers->>'X-Tamao-Refund-Ticket','UTF8')),'hex') into strict hash
 from net.fixture_requests where headers?'X-Tamao-Refund-Ticket';
 if public.studio_publica_refund_claim_v2(hash) is distinct from '{"probe":true}'::jsonb
 or public.studio_publica_refund_claim_v2(hash) is not null then raise exception 'probe replay'; end if;
 perform public.studio_publica_refund_finish_v2(null,null,'probe',null);
end $$;
SQL
db publica_prepay -1 < scripts/studio-publica-prepay-open-v2.sql
db publica_prepay -1 < scripts/studio-publica-checkout-resume-v3.sql
db publica_prepay -1 < scripts/studio-publica-feedback-v4.sql
db publica_prepay < tests/studio-publica-feedback-v4.sql
echo 'PUBLICA_FEEDBACK_OK: owner opt-in, restricted reasons, target, expiry and removal, same address, immutable consent, one refund, no premature new Pix'
db publica_prepay < tests/studio-publica-checkout-resume-v3.sql
echo 'PUBLICA_RESUME_OK: eleven scenarios, only cancelled unconfirmed Pix allows explicit new consent, old order and receipt kept'
db publica_prepay -1 < tests/studio-publica-prepay-v2.sql
echo 'PUBLICA_PREPAY_OK: consent, exact paid revision, approval and full term, free updates, refusal outbox, duplicate suppression, confirmation, no premature rewards'
db publica_release < tests/studio-publica-install-catalog-v1.sql
sha256sum scripts/studio-publica-{contract,start,open}-v1.sql
db publica_stage < tests/studio-publica-recovery-v1.sql
db publica_stage < tests/studio-publica-install-seed-v1.sql
for reader in tamao_backup supabase_read_only_user; do
  docker exec "$PUBLICA_DB_CONTAINER" pg_dump -U postgres --role="$reader" -d publica_stage \
    --data-only -Fc -t 'public.studio_publica_*' > "$tmp/$reader.dump"
  test -s "$tmp/$reader.dump"
done

# Keep parent orders, receipts and auth fixture. Empty every Publica relation
# in a separate database, verify zero rows, then restore from the reader dump.
db publica_ci -c 'create database publica_restore template publica_stage'
db publica_restore -c 'truncate public.studio_publica_pages_v1,public.studio_publica_control_v1,public.studio_publica_dispatch_v1 cascade'
snapshot() {
  db "$1" -At <<'SQL'
select format('select %L,count(*),md5(string_agg(to_jsonb(r)::text,chr(10) order by to_jsonb(r)::text)) from public.%I r',relname,relname)
from pg_class where relnamespace='public'::regnamespace and relkind='r' and starts_with(relname,'studio_publica_') order by relname
\gexec
SQL
}
snapshot publica_stage > "$tmp/source"
snapshot publica_restore > "$tmp/empty"
[[ $(grep -Ec '\|[1-9][0-9]*\|[0-9a-f]{32}$' "$tmp/source") == 9 ]]
[[ $(grep -Ec '\|0\|$' "$tmp/empty") == 9 ]]
docker exec -i "$PUBLICA_DB_CONTAINER" pg_restore --single-transaction --exit-on-error -U postgres \
  -d publica_restore < "$tmp/tamao_backup.dump"
snapshot publica_restore > "$tmp/result"
diff -u "$tmp/source" "$tmp/result"
db publica_restore <<'SQL'
do $$ begin
 if current_database()<>'publica_restore'
 or (select count(*)<>2 or min(starts_at)+interval '1440 hours'<>max(expires_at) from public.studio_publica_terms_v1)
 or (select count(*) from public.studio_publica_recovery_v1 where last_result='delivered')<>2
 or public.studio_publica_ready_v1() or public.studio_publica_dispatch_tick_v1()
 or public.studio_publica_view_v1('teste-restauracao') is not null
 or public.studio_publica_sale_ready_v1('studio_publica_30') then raise exception 'restored state';end if;
 update public.studio_publica_control_v1 set workspace_enabled=true;
 if public.studio_publica_view_v1('teste-restauracao')#>>'{document,content,title}' is distinct from 'Página de teste'
 then raise exception 'approved document lost';end if;
 update public.studio_publica_control_v1 set workspace_enabled=false;
end $$;
SQL
echo 'PUBLICA_RESTORE_OK: 9/9 tables equal, approved revision, two consecutive 30-day terms, duplicate delivery harmless, access paused'
