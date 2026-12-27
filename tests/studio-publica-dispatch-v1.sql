-- Fully local pg_net stand-in, PostgreSQL fixture only. No external requests.
begin;
do $$ begin
 if current_database()<>'publica_ci' or to_regclass('public.publica_fixture_finance') is null then raise exception 'WRONG_DB';end if;
end $$;
create schema net;
create schema extensions;
create extension pgcrypto with schema extensions;
create table net.fixture_requests(id bigint generated always as identity primary key,url text,headers jsonb,body jsonb);
create function net.http_post(url text,body jsonb default '{}',params jsonb default '{}',headers jsonb default '{}',timeout_milliseconds integer default 5000)
returns bigint language sql as $$
 insert into net.fixture_requests(url,headers,body) values($1,$4,$2) returning id
$$;
do $$
declare ticket text; digest text;
begin
 if has_function_privilege('service_role','public.studio_publica_dispatch_tick_v1()','execute')
 or has_function_privilege('anon','public.studio_publica_dispatch_consume_v1(text)','execute')
 or has_table_privilege('authenticated','public.studio_publica_dispatch_v1','select') then raise exception 'ticket ACL';end if;
 if public.studio_publica_dispatch_tick_v1() then raise exception 'dispatch active on install';end if;
 update public.studio_publica_control_v1 set recovery_enabled=true;
 if not public.studio_publica_dispatch_tick_v1() then raise exception 'worker did not enqueue';end if;
 if public.studio_publica_dispatch_tick_v1() then raise exception 'duplicate tick';end if;
 select headers->>'X-Tamao-Publica-Ticket' into strict ticket from net.fixture_requests
 where url='https://lgugwujpunhslavewffd.supabase.co/functions/v1/studio-publica-recovery' and body='{}'
 and headers-'{Content-Type}'::text[]-'{X-Tamao-Publica-Ticket}'::text[]='{}';
 if ticket is null or length(ticket)<>64 then raise exception 'missing restricted ticket';end if;
 digest:=encode(sha256(convert_to(ticket,'UTF8')),'hex');
 if public.studio_publica_dispatch_consume_v1(repeat('0',64)) then raise exception 'invalid ticket accepted';end if;
 if not public.studio_publica_dispatch_consume_v1(digest) then raise exception 'valid ticket refused';end if;
 if public.studio_publica_dispatch_consume_v1(digest) then raise exception 'ticket replayed';end if;
 update public.studio_publica_dispatch_v1 set last_sent_at=null;
 perform public.studio_publica_recovery_heartbeat_v1();
 if public.studio_publica_dispatch_tick_v1() then raise exception 'idle dispatch';end if;
 update public.studio_publica_control_v1 set recovery_checked_at=null;
 if not public.studio_publica_dispatch_tick_v1() then raise exception 'second dispatch';end if;
 update public.studio_publica_dispatch_v1 set expires_at=clock_timestamp()-interval '1 second' returning ticket_sha into digest;
 if public.studio_publica_dispatch_consume_v1(digest) then raise exception 'expired ticket accepted';end if;
 raise notice 'PUBLICA_DISPATCH_OK: disabled install, one-use scoped tickets, invalid and expired tickets denied, idle throttling, no live HTTP';
end $$;
rollback;
