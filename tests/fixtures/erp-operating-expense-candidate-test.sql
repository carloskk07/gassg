-- Disposable standalone database ONLY. All users and transactions below are synthetic.
\set ON_ERROR_STOP on
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
-- Match the already-existing production backup role; no login in disposable tests.
create role tamao_backup nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create table public.platform_admins(user_id uuid primary key references auth.users(id),active boolean not null,admin_role text not null);
create table public.platform_campaign_marketing_costs_v1_255(proof_reference text not null);
insert into auth.users values
 ('11111111-1111-4111-8111-000000000001'),('11111111-1111-4111-8111-000000000002'),('11111111-1111-4111-8111-000000000003');
insert into public.platform_admins values
 ('11111111-1111-4111-8111-000000000001',true,'superadmin'),
 ('11111111-1111-4111-8111-000000000002',true,'finance'),
 ('11111111-1111-4111-8111-000000000003',false,'superadmin');
insert into public.platform_campaign_marketing_costs_v1_255 values('marketing-reference-001');
\ir erp-operating-expense-candidate.sql
do $$
begin
 if has_schema_privilege('authenticated','platform_operating_expense_private','USAGE')
 or has_function_privilege('anon','public.admin_operating_expense_event_v1(uuid,uuid,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.admin_operating_expense_report_v1(uuid,date,integer,text)','EXECUTE')
 or has_table_privilege('service_role','platform_operating_expense_private.expenses','UPDATE')
 or has_table_privilege('service_role','platform_operating_expense_private.payments','INSERT')
 or has_table_privilege('service_role','platform_operating_expense_private.corrections','DELETE')
 then raise exception 'ACL failure';end if;
end $$;
set local role service_role;
do $$
declare
 owner_id constant uuid:='11111111-1111-4111-8111-000000000001';
 finance_id constant uuid:='11111111-1111-4111-8111-000000000002';
 inactive_id constant uuid:='11111111-1111-4111-8111-000000000003';
 expense_id constant uuid:='22222222-2222-4222-8222-000000000001';
 payment_id constant uuid:='33333333-3333-4333-8333-000000000001';
 request_id constant uuid:='44444444-4444-4444-8444-000000000001';
 today date:=(clock_timestamp() at time zone 'America/Sao_Paulo')::date;
 month_start date;
 record_payload jsonb;payment_payload jsonb; result jsonb;
begin
 month_start:=date_trunc('month',today)::date;
 record_payload:=jsonb_build_object('kind','record','expenseId',expense_id,'category','software','amountCents',10000,
 'competenceOn',month_start,'dueOn',today-1,'description','Synthetic software cost');
 payment_payload:=jsonb_build_object('kind','payment_declared','expenseId',expense_id,'paymentId',payment_id,
 'amountCents',4000,'paidOn',today,'method','pix','proofReference','synthetic-payment-reference');
 begin
  perform public.admin_operating_expense_event_v1(finance_id,request_id,record_payload);
  raise exception 'finance write accepted';
 exception when insufficient_privilege then null;end;
 begin
  perform public.admin_operating_expense_report_v1(inactive_id,month_start);
  raise exception 'inactive read accepted';
 exception when insufficient_privilege then null;end;
 result:=public.admin_operating_expense_event_v1(owner_id,request_id,record_payload);
 if result->>'recorded'<>'true' or result->>'cashMoved'<>'false' or result->>'replayed'<>'false' then raise exception 'record invalid';end if;
 result:=public.admin_operating_expense_event_v1(owner_id,request_id,record_payload);
 if result->>'replayed'<>'true' then raise exception 'replay invalid';end if;
 begin
  perform public.admin_operating_expense_event_v1(owner_id,request_id,record_payload||'{"amountCents":20000}'::jsonb);
  raise exception 'changed replay accepted';
 exception when unique_violation then null;end;
 begin
  perform public.admin_operating_expense_event_v1(owner_id,'44444444-4444-4444-8444-000000000002',payment_payload||'{"proofReference":"MARKETING-REFERENCE-001"}'::jsonb);
  raise exception 'existing campaign receipt accepted';
 exception when unique_violation then null;end;
 perform public.admin_operating_expense_event_v1(owner_id,'44444444-4444-4444-8444-000000000002',payment_payload);
 result:=public.admin_operating_expense_payments_v1(finance_id,expense_id,0);
 if result->>'totalCount'<>'1' or result->'rows'->0->>'paymentId'<>payment_id::text
 or result->'rows'->0->>'voided'<>'false' then raise exception 'payment history invalid';end if;
 result:=public.admin_operating_expense_payments_v1(finance_id,expense_id,50);
 if result->>'totalCount'<>'1' or jsonb_array_length(result->'rows')<>0 then raise exception 'history pagination invalid';end if;
 result:=public.admin_operating_expense_report_v1(finance_id,month_start,0,'software');
 if result->>'category'<>'software' or result->>'committedCents'<>'10000' or jsonb_array_length(result->'rows')<>1 then raise exception 'category filter invalid';end if;
 result:=public.admin_operating_expense_report_v1(finance_id,month_start,0,'taxes');
 if result->>'committedCents'<>'0' or result->>'totalCount'<>'0' then raise exception 'category filter leak';end if;
 result:=public.admin_operating_expense_report_v1(finance_id,month_start,100);
 if result->>'committedCents'<>'10000' or jsonb_array_length(result->'rows')<>0 then raise exception 'report pagination invalid';end if;
 result:=public.admin_operating_expense_report_v1(finance_id,month_start);
 if result->>'committedCents'<>'10000' or result->>'declaredPaidCents'<>'4000' or result->>'openCents'<>'6000'
 or result->>'overdueCents'<>'6000' or result->>'bankVerified'<>'false' then raise exception 'partial report invalid: %',result;end if;
 begin
  perform public.admin_operating_expense_event_v1(owner_id,'44444444-4444-4444-8444-000000000003',payment_payload||'{"paymentId":"33333333-3333-4333-8333-000000000002","amountCents":6001,"proofReference":"different-proof-0001"}'::jsonb);
  raise exception 'overpayment accepted';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.admin_operating_expense_event_v1(owner_id,'44444444-4444-4444-8444-000000000004',jsonb_build_object('kind','expense_voided','expenseId',expense_id,'reason','Synthetic correction reason'));
  raise exception 'active paid expense voided';
 exception when invalid_parameter_value then null;end;
 perform public.admin_operating_expense_event_v1(owner_id,'44444444-4444-4444-8444-000000000005',jsonb_build_object('kind','payment_voided','expenseId',expense_id,'paymentId',payment_id,'reason','Synthetic payment correction'));
 result:=public.admin_operating_expense_report_v1(finance_id,month_start);
 if result->>'declaredPaidCents'<>'0' or result->>'openCents'<>'10000' then raise exception 'payment correction invalid';end if;
 result:=public.admin_operating_expense_payments_v1(finance_id,expense_id,0);
 if result->'rows'->0->>'voided'<>'true' or result->'rows'->0->>'voidReason'<>'Synthetic payment correction' then raise exception 'correction history missing';end if;
 perform public.admin_operating_expense_event_v1(owner_id,'44444444-4444-4444-8444-000000000006',jsonb_build_object('kind','expense_voided','expenseId',expense_id,'reason','Synthetic expense correction'));
 result:=public.admin_operating_expense_report_v1(finance_id,month_start);
 if result->>'committedCents'<>'0' or result->>'openCents'<>'0' or result->>'totalCount'<>'1'
 or result->'rows'->0->>'voided'<>'true' then raise exception 'expense correction invalid';end if;
end $$;
reset role;
do $$begin
 begin
  insert into public.platform_campaign_marketing_costs_v1_255 values('SYNTHETIC-PAYMENT-REFERENCE');
  raise exception 'operating reference reused in marketing';
 exception when unique_violation then null;end;
end $$;
do $$begin
 if (select count(*) from platform_operating_expense_private.expenses)<>1
 or (select count(*) from platform_operating_expense_private.payments)<>1
 or (select count(*) from platform_operating_expense_private.corrections)<>2
 then raise exception 'immutable history missing';end if;
end $$;

do $backup$
declare t text;
begin
 if not has_schema_privilege('tamao_backup','platform_operating_expense_private','USAGE')
 or has_schema_privilege('tamao_backup','platform_operating_expense_private','CREATE')
 then raise exception 'backup schema privilege incorrect';end if;
 foreach t in array array['expenses','payments','corrections','requests'] loop
  if not has_table_privilege('tamao_backup','platform_operating_expense_private.'||t,'SELECT')
  or exists(select 1 from unnest(array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p where has_table_privilege('tamao_backup','platform_operating_expense_private.'||t,p))
  then raise exception 'backup table privilege incorrect: %',t;end if;
 end loop;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='platform_operating_expense_private' or (n.nspname='public' and p.proname like 'admin_operating_expense_%'))
 and has_function_privilege('tamao_backup',p.oid,'EXECUTE'))
 then raise exception 'backup must not execute expense RPC';end if;
end;
$backup$;
set local role tamao_backup;
do $backup$
begin
 if (select count(*) from platform_operating_expense_private.expenses)<>1
 or (select count(*) from platform_operating_expense_private.payments)<>1
 or (select count(*) from platform_operating_expense_private.corrections)<>2
 or (select count(*) from platform_operating_expense_private.requests)<>4
 then raise exception 'backup role cannot read all immutable events';end if;
end;
$backup$;
reset role;
rollback;
