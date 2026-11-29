-- Candidate only: not an installed migration. Run in disposable PostgreSQL.
-- No external transfers; declarations and corrections are append-only.
create schema platform_operating_expense_private;
revoke all on schema platform_operating_expense_private from public,anon,authenticated,service_role;
grant usage on schema platform_operating_expense_private to service_role;

create table platform_operating_expense_private.expenses (
 expense_id uuid primary key,
 request_id uuid not null unique,
 category text not null check(category in ('infrastructure','software','communications','professional_services','taxes','office','bank_fees','other')),
 amount_cents bigint not null check(amount_cents between 1 and 100000000),
 competence_on date not null,
 due_on date not null,
 description text not null check(length(description) between 3 and 240),
 actor_id uuid not null references auth.users(id),
 recorded_at timestamptz not null default clock_timestamp()
);
create index operating_expense_competence on platform_operating_expense_private.expenses(competence_on,expense_id);
create index operating_expense_due on platform_operating_expense_private.expenses(due_on,expense_id);
create index operating_expense_actor on platform_operating_expense_private.expenses(actor_id);
create table platform_operating_expense_private.payments (
 payment_id uuid primary key,
 expense_id uuid not null references platform_operating_expense_private.expenses(expense_id),
 request_id uuid not null unique,
 amount_cents bigint not null check(amount_cents between 1 and 100000000),
 paid_on date not null,
 method text not null check(method in ('pix','bank_transfer','card','cash','other')),
 proof_reference text not null check(proof_reference ~ '^[A-Za-z0-9 .:/_-]{12,120}$'),
 actor_id uuid not null references auth.users(id),
 recorded_at timestamptz not null default clock_timestamp()
);
create unique index operating_payment_reference on platform_operating_expense_private.payments(lower(proof_reference));
create index operating_payment_expense on platform_operating_expense_private.payments(expense_id);
create index operating_payment_actor on platform_operating_expense_private.payments(actor_id);
create table platform_operating_expense_private.corrections (
 request_id uuid primary key,
 expense_id uuid not null references platform_operating_expense_private.expenses(expense_id),
 payment_id uuid unique references platform_operating_expense_private.payments(payment_id),
 reason text not null check(length(reason) between 12 and 240),
 actor_id uuid not null references auth.users(id),
 recorded_at timestamptz not null default clock_timestamp()
);
create unique index operating_expense_void on platform_operating_expense_private.corrections(expense_id) where payment_id is null;
create index operating_correction_expense on platform_operating_expense_private.corrections(expense_id);
create index operating_correction_actor on platform_operating_expense_private.corrections(actor_id);
create table platform_operating_expense_private.requests (
 request_id uuid primary key,
 actor_id uuid not null references auth.users(id),
 payload jsonb not null,
 recorded_at timestamptz not null default clock_timestamp()
);
create index operating_request_actor on platform_operating_expense_private.requests(actor_id);
alter table platform_operating_expense_private.expenses enable row level security;
alter table platform_operating_expense_private.payments enable row level security;
alter table platform_operating_expense_private.corrections enable row level security;
alter table platform_operating_expense_private.requests enable row level security;
revoke all on all tables in schema platform_operating_expense_private from public,anon,authenticated,service_role;

create function platform_operating_expense_private.record_event(p_actor uuid,p_request uuid,p_payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare
 v_kind text:=p_payload->>'kind'; v_expense uuid; v_payment uuid;
 v_amount bigint; v_paid bigint; v_category text; v_competence date; v_due date; v_date date;
 v_description text; v_method text; v_ref text; v_reason text;
 v_existing platform_operating_expense_private.requests%rowtype;
 v_row platform_operating_expense_private.expenses%rowtype;
 v_today date:=(clock_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
 if p_actor is null or not exists(select 1 from public.platform_admins a where a.user_id=p_actor and a.active and a.admin_role='superadmin')
 then raise exception 'OPERATING_EXPENSE_DENIED' using errcode='42501'; end if;
 if p_request is null or p_payload is null or jsonb_typeof(p_payload)<>'object' or length(p_payload::text)>2048
 or v_kind is null or v_kind not in ('record','payment_declared','payment_voided','expense_voided')
 then raise exception 'OPERATING_EXPENSE_INVALID' using errcode='22023'; end if;
 -- A request may not be used for a second operation or actor.
 perform pg_advisory_xact_lock(hashtextextended('operating-expense-request:'||p_request::text,0));
 select * into v_existing from platform_operating_expense_private.requests where request_id=p_request;
 if found then
  if v_existing.actor_id<>p_actor or v_existing.payload<>p_payload then
   raise exception 'OPERATING_EXPENSE_REPLAY_CONFLICT' using errcode='23505';
  end if;
  return jsonb_build_object('source','operating_expense_event_v1','recorded',true,'replayed',true,'bankVerified',false,'cashMoved',false);
 end if;
 v_expense:=(p_payload->>'expenseId')::uuid;
 if v_expense is null then raise exception 'OPERATING_EXPENSE_INVALID' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('operating-expense:'||v_expense::text,0));
 if v_kind='record' then
  if p_payload - array['kind','expenseId','amountCents','category','competenceOn','dueOn','description']::text[] <> '{}'::jsonb
  then raise exception 'OPERATING_EXPENSE_UNKNOWN_FIELD' using errcode='22023';end if;
  v_category:=p_payload->>'category';v_description:=btrim(p_payload->>'description');
  if jsonb_typeof(p_payload->'amountCents') is distinct from 'number' or coalesce(p_payload->>'amountCents','') !~ '^[0-9]{1,9}$'
    or coalesce(p_payload->>'competenceOn','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or coalesce(p_payload->>'dueOn','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or v_description is null or v_description ~ '[[:cntrl:]]'
  then raise exception 'OPERATING_EXPENSE_INVALID' using errcode='22023';end if;
  v_amount:=(p_payload->>'amountCents')::bigint;
  v_competence:=(p_payload->>'competenceOn')::date;v_due:=(p_payload->>'dueOn')::date;
  insert into platform_operating_expense_private.expenses(expense_id,request_id,category,amount_cents,competence_on,due_on,description,actor_id)
  values(v_expense,p_request,v_category,v_amount,v_competence,v_due,v_description,p_actor);
 else
  select * into v_row from platform_operating_expense_private.expenses where expense_id=v_expense for update;
  if not found or exists(select 1 from platform_operating_expense_private.corrections c where c.expense_id=v_expense and c.payment_id is null)
  then raise exception 'OPERATING_EXPENSE_NOT_ACTIVE' using errcode='22023';end if;
  select coalesce(sum(p.amount_cents),0)::bigint into v_paid
  from platform_operating_expense_private.payments p
  where p.expense_id=v_expense and not exists(select 1 from platform_operating_expense_private.corrections c where c.payment_id=p.payment_id);
  if v_kind='payment_declared' then
   if p_payload - array['kind','expenseId','paymentId','amountCents','paidOn','method','proofReference']::text[] <> '{}'::jsonb
   or jsonb_typeof(p_payload->'amountCents') is distinct from 'number' or coalesce(p_payload->>'amountCents','') !~ '^[0-9]{1,9}$'
   or coalesce(p_payload->>'paidOn','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   then raise exception 'OPERATING_PAYMENT_INVALID' using errcode='22023';end if;
   v_payment:=(p_payload->>'paymentId')::uuid;v_amount:=(p_payload->>'amountCents')::bigint;
   v_date:=(p_payload->>'paidOn')::date;v_method:=p_payload->>'method';v_ref:=btrim(p_payload->>'proofReference');
   if v_date>v_today or v_amount<1 or v_amount>v_row.amount_cents-v_paid
   then raise exception 'OPERATING_PAYMENT_INVALID' using errcode='22023';end if;
   -- Share a reference lock with marketing to prevent concurrent double entry.
   perform pg_advisory_xact_lock(hashtextextended('platform-expense-proof:'||lower(v_ref),0));
   if exists(select 1 from public.platform_campaign_marketing_costs_v1_255 m where lower(m.proof_reference)=lower(v_ref))
   then raise exception 'OPERATING_PAYMENT_ALREADY_MARKETING' using errcode='23505';end if;
   insert into platform_operating_expense_private.payments(payment_id,expense_id,request_id,amount_cents,paid_on,method,proof_reference,actor_id)
   values(v_payment,v_expense,p_request,v_amount,v_date,v_method,v_ref,p_actor);
  else
   v_reason:=btrim(p_payload->>'reason');
   if v_reason is null or v_reason ~ '[[:cntrl:]]' then raise exception 'OPERATING_CORRECTION_INVALID' using errcode='22023';end if;
   if v_kind='payment_voided' then
    if p_payload - array['kind','expenseId','paymentId','reason']::text[] <> '{}'::jsonb
    then raise exception 'OPERATING_CORRECTION_INVALID' using errcode='22023';end if;
    v_payment:=(p_payload->>'paymentId')::uuid;
    if v_payment is null or not exists(select 1 from platform_operating_expense_private.payments p where p.payment_id=v_payment and p.expense_id=v_expense)
    then raise exception 'OPERATING_CORRECTION_INVALID' using errcode='22023';end if;
   else
    if p_payload - array['kind','expenseId','reason']::text[] <> '{}'::jsonb or v_paid<>0
    then raise exception 'OPERATING_CORRECTION_INVALID' using errcode='22023';end if;
    v_payment:=null;
   end if;
   insert into platform_operating_expense_private.corrections(request_id,expense_id,payment_id,reason,actor_id)
   values(p_request,v_expense,v_payment,v_reason,p_actor);
  end if;
 end if;
 insert into platform_operating_expense_private.requests(request_id,actor_id,payload) values(p_request,p_actor,p_payload);
 return jsonb_build_object('source','operating_expense_event_v1','recorded',true,'replayed',false,'bankVerified',false,'cashMoved',false);
end;$$;

create function platform_operating_expense_private.report(p_actor uuid,p_month date,p_offset integer default 0,p_category text default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare
 v_today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 v_result jsonb;
begin
 if p_actor is null or not exists(select 1 from public.platform_admins a where a.user_id=p_actor and a.active and a.admin_role in ('superadmin','finance'))
 then raise exception 'OPERATING_EXPENSE_DENIED' using errcode='42501';end if;
 if p_month is null or extract(day from p_month)<>1 or p_offset is null or p_offset<0 or p_offset>1000000 or (p_category is not null and p_category not in ('infrastructure','software','communications','professional_services','taxes','office','bank_fees','other'))
 then raise exception 'OPERATING_EXPENSE_MONTH_INVALID' using errcode='22023';end if;
 with scope as (
  select e.*,exists(select 1 from platform_operating_expense_private.corrections c where c.expense_id=e.expense_id and c.payment_id is null) as voided
  from platform_operating_expense_private.expenses e where e.competence_on>=p_month and e.competence_on<(p_month+interval '1 month')::date and (p_category is null or e.category=p_category)
 ), amounts as (
  select s.*,coalesce((select sum(p.amount_cents) from platform_operating_expense_private.payments p
   where p.expense_id=s.expense_id and not exists(select 1 from platform_operating_expense_private.corrections c where c.payment_id=p.payment_id)),0)::bigint as paid
  from scope s
 ), totals as (
  select count(*) as n,coalesce(sum(amount_cents) filter(where not voided),0) as committed,
   coalesce(sum(paid) filter(where not voided),0) as paid,
   coalesce(sum(amount_cents-paid) filter(where not voided),0) as outstanding,
   coalesce(sum(amount_cents-paid) filter(where not voided and due_on<v_today),0) as overdue
  from amounts
 )
 select jsonb_build_object('source','operating_expense_report_v1','month',p_month,'category',p_category,'asOf',v_today,
  'bankVerified',false,'cashMoved',false,'readOnly',true,'totalCount',n,'rowLimit',100,'offset',p_offset,'truncated',n>p_offset+100,
  'committedCents',committed,'declaredPaidCents',paid,'openCents',outstanding,'overdueCents',overdue,
  'rows',(select coalesce(jsonb_agg(jsonb_build_object('expenseId',a.expense_id,'category',a.category,'description',a.description,
   'competenceOn',a.competence_on,'dueOn',a.due_on,'amountCents',a.amount_cents,'declaredPaidCents',a.paid,
   'outstandingCents',case when a.voided then 0 else a.amount_cents-a.paid end,'voided',a.voided)
   order by a.due_on,a.expense_id),'[]'::jsonb) from (select * from amounts order by due_on,expense_id limit 100 offset p_offset)a))
 into v_result from totals;
 return v_result;
end;$$;

revoke all on function platform_operating_expense_private.record_event(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
revoke all on function platform_operating_expense_private.report(uuid,date,integer,text) from public,anon,authenticated,service_role;
grant execute on function platform_operating_expense_private.record_event(uuid,uuid,jsonb) to service_role;
grant execute on function platform_operating_expense_private.report(uuid,date,integer,text) to service_role;
create function public.admin_operating_expense_event_v1(p_actor uuid,p_request uuid,p_payload jsonb)
returns jsonb language sql volatile security invoker set search_path=pg_catalog as $$
 select platform_operating_expense_private.record_event($1,$2,$3)
$$;
create function public.admin_operating_expense_report_v1(p_actor uuid,p_month date,p_offset integer default 0,p_category text default null)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select platform_operating_expense_private.report($1,$2,$3,$4)
$$;
revoke all on function public.admin_operating_expense_event_v1(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.admin_operating_expense_report_v1(uuid,date,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_operating_expense_event_v1(uuid,uuid,jsonb) to service_role;
grant execute on function public.admin_operating_expense_report_v1(uuid,date,integer,text) to service_role;

-- A separately paged, authorized history is necessary to correct any declared
-- payment without exposing all transactions in the monthly report.
create function platform_operating_expense_private.payment_history(p_actor uuid,p_expense uuid,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare v_result jsonb;
begin
 if p_actor is null or not exists(select 1 from public.platform_admins a where a.user_id=p_actor and a.active and a.admin_role in ('superadmin','finance'))
 then raise exception 'OPERATING_EXPENSE_DENIED' using errcode='42501';end if;
 if p_expense is null or p_offset is null or p_offset<0 or p_offset>1000000
 or not exists(select 1 from platform_operating_expense_private.expenses e where e.expense_id=p_expense)
 then raise exception 'OPERATING_EXPENSE_INVALID' using errcode='22023';end if;
 with scope as (
  select p.*,c.reason,c.recorded_at as corrected_at from platform_operating_expense_private.payments p
  left join platform_operating_expense_private.corrections c on c.payment_id=p.payment_id
  where p.expense_id=p_expense
 ), totals as(select count(*) as n from scope)
 select jsonb_build_object('source','operating_expense_payment_history_v1','expenseId',p_expense,
  'readOnly',true,'bankVerified',false,'cashMoved',false,'totalCount',n,'rowLimit',50,'offset',p_offset,'truncated',n>p_offset+50,
  'rows',(select coalesce(jsonb_agg(jsonb_build_object('paymentId',a.payment_id,'amountCents',a.amount_cents,
  'paidOn',a.paid_on,'method',a.method,'recordedAt',a.recorded_at,'voided',a.corrected_at is not null,'voidReason',a.reason)
  order by a.recorded_at desc,a.payment_id),'[]'::jsonb) from (select * from scope order by recorded_at desc,payment_id limit 50 offset p_offset)a))
 into v_result from totals;
 return v_result;
end;$$;
revoke all on function platform_operating_expense_private.payment_history(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function platform_operating_expense_private.payment_history(uuid,uuid,integer) to service_role;
create function public.admin_operating_expense_payments_v1(p_actor uuid,p_expense uuid,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select platform_operating_expense_private.payment_history($1,$2,$3)
$$;
revoke all on function public.admin_operating_expense_payments_v1(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.admin_operating_expense_payments_v1(uuid,uuid,integer) to service_role;

-- Keep the existing marketing workflow authoritative, but reject a proof already
-- claimed by operating expenses, including corrected declarations.
create function platform_operating_expense_private.guard_marketing_proof()
returns trigger language plpgsql volatile security definer set search_path=pg_catalog as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('platform-expense-proof:'||lower(new.proof_reference),0));
 if exists(select 1 from platform_operating_expense_private.payments p where lower(p.proof_reference)=lower(new.proof_reference))
 then raise exception 'OPERATING_PAYMENT_ALREADY_RECORDED' using errcode='23505';end if;
 return new;
end;$$;
revoke all on function platform_operating_expense_private.guard_marketing_proof() from public,anon,authenticated,service_role;
create trigger operating_expense_marketing_proof_guard before insert or update of proof_reference
 on public.platform_campaign_marketing_costs_v1_255 for each row execute function platform_operating_expense_private.guard_marketing_proof();

-- Keep the existing dedicated read-only recovery role able to export this
-- private schema. Local environments may not have this deployment-specific role.
-- Do not create a login, grant BYPASSRLS, or grant execution / mutation rights.
do $backup$
begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='tamao_backup') then
  grant usage on schema platform_operating_expense_private to tamao_backup;
  grant select on all tables in schema platform_operating_expense_private to tamao_backup;
  revoke insert,update,delete,truncate,references,trigger on all tables in schema platform_operating_expense_private from tamao_backup;
  revoke execute on all functions in schema platform_operating_expense_private from tamao_backup;
  revoke execute on function public.admin_operating_expense_event_v1(uuid,uuid,jsonb) from tamao_backup;
  revoke execute on function public.admin_operating_expense_report_v1(uuid,date,integer,text) from tamao_backup;
  revoke execute on function public.admin_operating_expense_payments_v1(uuid,uuid,integer) from tamao_backup;
 end if;
end;
$backup$;
