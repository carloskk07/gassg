-- Disposable candidate only. Persist per-phase progress without a new cron or PSP call.
-- Lease fencing prevents a slow/restarted worker from committing stale progress.
create table public.studio_premium_reconcile_cursor_candidate_v1(
 phase text primary key check(phase in ('net','realization','allocation','benefits')),
 after_order_id uuid,
 lease_token uuid,
 lease_until timestamptz,
 last_completed_at timestamptz,
 completed_cycles bigint not null default 0 check(completed_cycles>=0),
 check((lease_token is null)=(lease_until is null))
);
insert into public.studio_premium_reconcile_cursor_candidate_v1(phase) values('net'),('realization'),('allocation'),('benefits');
alter table public.studio_premium_reconcile_cursor_candidate_v1 enable row level security;
revoke all on public.studio_premium_reconcile_cursor_candidate_v1 from public,anon,authenticated,service_role;
grant select on public.studio_premium_reconcile_cursor_candidate_v1 to service_role;
create function public.studio_premium_reconcile_claim_candidate_v1(p_phase text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $claim$
declare c public.studio_premium_reconcile_cursor_candidate_v1%rowtype;v_now timestamptz;v_token uuid;v_controls public.studio_premium_controls_candidate_v1%rowtype;
begin
 if p_phase is null or p_phase not in ('net','realization','allocation','benefits') then raise exception 'STUDIO_CURSOR_PHASE' using errcode='22023';end if;
 select * into strict v_controls from public.studio_premium_controls_candidate_v1 where singleton for share;
 if not v_controls.net_enabled or (p_phase<>'net' and not v_controls.realization_enabled) then return jsonb_build_object('state','disabled');end if;
 select * into strict c from public.studio_premium_reconcile_cursor_candidate_v1 where phase=p_phase for update;
 v_now:=clock_timestamp();
 if c.lease_until>v_now then return jsonb_build_object('state','busy');end if;
 v_token:=gen_random_uuid();
 update public.studio_premium_reconcile_cursor_candidate_v1 set lease_token=v_token,lease_until=v_now+interval '2 minutes' where phase=p_phase;
 return jsonb_build_object('state','claimed','phase',p_phase,'token',v_token,'after',c.after_order_id);
end $claim$;
revoke all on function public.studio_premium_reconcile_claim_candidate_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_reconcile_claim_candidate_v1(text) to service_role;
create function public.studio_premium_reconcile_finish_candidate_v1(p_phase text,p_token uuid,p_after uuid,p_next uuid,p_more boolean)
returns text language plpgsql security definer set search_path=pg_catalog as $finish$
declare c public.studio_premium_reconcile_cursor_candidate_v1%rowtype;v_now timestamptz;
begin
 if p_phase is null or p_phase not in ('net','realization','allocation','benefits') or p_token is null or p_more is null or (p_more and (p_next is null or (p_after is not null and p_next<=p_after))) or (not p_more and p_next is not null) then raise exception 'STUDIO_CURSOR_FINISH_INPUT' using errcode='22023';end if;
 select * into strict c from public.studio_premium_reconcile_cursor_candidate_v1 where phase=p_phase for update;
 v_now:=clock_timestamp();
 if c.lease_token is distinct from p_token or c.lease_until is null or c.lease_until<=v_now or c.after_order_id is distinct from p_after then return 'stale';end if;
 update public.studio_premium_reconcile_cursor_candidate_v1 set after_order_id=p_next,lease_token=null,lease_until=null,last_completed_at=v_now,completed_cycles=completed_cycles+case when p_more then 0 else 1 end where phase=p_phase;
 return 'saved';
end $finish$;
revoke all on function public.studio_premium_reconcile_finish_candidate_v1(text,uuid,uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.studio_premium_reconcile_finish_candidate_v1(text,uuid,uuid,uuid,boolean) to service_role;
