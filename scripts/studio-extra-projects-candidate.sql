-- S4 feature candidate: actual persistence of additional PRIVATE projects.
-- Disposable DB only. No existing free project, publication, or payment
-- schema is changed. No public route. Load after the candidate ledger.
-- Four extra active projects is a technical test limit, not a commercial offer.
create table public.studio_extra_projects_candidate_v1(
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 revision bigint not null default 1 check(revision between 1 and 9007199254740991),
 draft jsonb,
 deleted boolean not null default false,
 last_key uuid not null,
 updated_at timestamptz not null default clock_timestamp(),
 check((deleted and draft is null) or (not deleted and draft is not null and jsonb_typeof(draft)='object' and octet_length(draft::text)<=50000))
);
create index studio_extra_candidate_owner_idx on public.studio_extra_projects_candidate_v1(owner_id,id) where not deleted;
alter table public.studio_extra_projects_candidate_v1 enable row level security;
revoke all on public.studio_extra_projects_candidate_v1 from public,anon,authenticated,service_role;
grant select,insert,update on public.studio_extra_projects_candidate_v1 to service_role;
-- Like the existing private Studio, the trusted Edge must validate the full
-- document via validateDocument and derive the owner from verified Auth.
-- SQL independently validates structural and size bounds.
create function public.studio_extra_validate_candidate_v1(d jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $$
begin
 if d is null or jsonb_typeof(d)<>'object' or octet_length(d::text)>50000
 or d->'version' is distinct from '1'::jsonb
 or not coalesce(d->>'theme' in ('forest','midnight','sand','ocean'),false)
 or jsonb_typeof(d->'title') is distinct from 'string'
 or length(btrim(d->>'title')) not between 1 and 90
 or jsonb_typeof(d->'subtitle') is distinct from 'string' or length(d->>'subtitle')>180
 or jsonb_typeof(d->'blocks') is distinct from 'array'
 then return false;end if;
 return jsonb_array_length(d->'blocks')<=8;
end $$;
-- Lock candidate grants before the access decision. Refund/hold updates
-- the same rows; a writer that observes revocation cannot edit or create.
-- Existing saved documents stay readable, exportable and deletable even
-- when access expires or is revoked. No auto-deletion of user content.
create function public.studio_extra_write_candidate_v1(p_owner uuid,p_id uuid,p_action text,p_key uuid,p_expected bigint,p_document jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r public.studio_extra_projects_candidate_v1%rowtype;
begin
 if p_owner is null or p_id is null or p_key is null or p_action is null or p_action not in ('create','save','delete')
 or (p_action='create' and p_expected is not null)
 or (p_action<>'create' and (p_expected is null or p_expected not between 1 and 9007199254740990))
 or (p_action='delete' and p_document is not null)
 then raise exception 'STUDIO_EXTRA_INVALID_REQUEST';end if;
 if p_action<>'delete' and not public.studio_extra_validate_candidate_v1(p_document) then raise exception 'STUDIO_EXTRA_INVALID_DOCUMENT';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-extra-owner:'||p_owner::text,0));
 select * into r from public.studio_extra_projects_candidate_v1 where id=p_id and owner_id=p_owner for update;
 if found and r.last_key=p_key then
  if p_action='create' and r.revision=1 and not r.deleted and r.draft=p_document
  or p_action='save' and not r.deleted and r.revision=p_expected+1 and r.draft=p_document
  or p_action='delete' and r.deleted and r.revision=p_expected+1
  then return case when r.deleted then null else jsonb_build_object('id',r.id,'revision',r.revision,'draft',r.draft) end;end if;
  raise exception 'STUDIO_EXTRA_REPLAY_CONFLICT';
 end if;
 if p_action='create' and r.id is not null then raise exception 'STUDIO_EXTRA_EXISTS';end if;
 if p_action<>'create' and (r.id is null or r.deleted) then raise exception 'STUDIO_EXTRA_NOT_FOUND';end if;
 if p_action<>'create' and r.revision<>p_expected then raise exception 'STUDIO_EXTRA_REVISION_CONFLICT';end if;
 if p_action<>'delete' then
  perform g.order_id from public.studio_premium_grants_candidate_v1 g
   join public.studio_premium_orders_candidate_v1 o on o.id=g.order_id
   join public.studio_premium_offers_candidate_v1 f on f.id=o.offer_id
   where o.owner_id=p_owner and f.product_key='studio_extra_projects' order by g.order_id for update of g;
  if not public.studio_premium_active_candidate_v1(p_owner,'studio_extra_projects') then raise exception 'STUDIO_EXTRA_ACCESS_REQUIRED';end if;
 end if;
 if p_action='create' then
  if (select count(*) from public.studio_extra_projects_candidate_v1 where owner_id=p_owner and not deleted)>=4 then raise exception 'STUDIO_EXTRA_CAPACITY';end if;
  -- Bound retained replay tombstones as well as live data in the candidate.
  -- The future production policy must define retention and safe cleanup.
  if (select count(*) from public.studio_extra_projects_candidate_v1 where owner_id=p_owner)>=1000 then raise exception 'STUDIO_EXTRA_REVIEW_REQUIRED';end if;
  insert into public.studio_extra_projects_candidate_v1(id,owner_id,draft,last_key) values(p_id,p_owner,p_document,p_key) returning * into r;
 elsif p_action='save' then
  update public.studio_extra_projects_candidate_v1 set draft=p_document,revision=revision+1,last_key=p_key,updated_at=clock_timestamp()
   where id=p_id and owner_id=p_owner and revision=p_expected returning * into r;
 else
  -- Retain only minimal replay metadata; remove the actual private content.
  update public.studio_extra_projects_candidate_v1 set draft=null,deleted=true,revision=revision+1,last_key=p_key,updated_at=clock_timestamp()
   where id=p_id and owner_id=p_owner and revision=p_expected returning * into r;
 end if;
 return case when r.deleted then null else jsonb_build_object('id',r.id,'revision',r.revision,'draft',r.draft) end;
end $$;
create function public.studio_extra_read_candidate_v1(p_owner uuid,p_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select jsonb_build_object('id',id,'revision',revision,'draft',draft) from public.studio_extra_projects_candidate_v1 where id=p_id and owner_id=p_owner and not deleted
$$;
create function public.studio_extra_list_candidate_v1(p_owner uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'revision',revision,'title',draft->>'title','updatedAt',updated_at) order by updated_at desc,id),'[]'::jsonb)
 from public.studio_extra_projects_candidate_v1 where owner_id=p_owner and not deleted
$$;
revoke all on function public.studio_extra_validate_candidate_v1(jsonb),public.studio_extra_write_candidate_v1(uuid,uuid,text,uuid,bigint,jsonb),public.studio_extra_read_candidate_v1(uuid,uuid),public.studio_extra_list_candidate_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_extra_validate_candidate_v1(jsonb),public.studio_extra_write_candidate_v1(uuid,uuid,text,uuid,bigint,jsonb),public.studio_extra_read_candidate_v1(uuid,uuid),public.studio_extra_list_candidate_v1(uuid) to service_role;

-- Product-specific provisioning candidate. Only the implemented extra-project
-- capability is eligible. Browser cannot call; no caller-supplied payment,
-- amount, duration, event or status. Receipt is not a delivery by itself.
-- The grant is the actual authorization used by the private workspace.
create function public.studio_extra_deliver_candidate_v1(p_order uuid,p_owner uuid)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare o public.studio_premium_orders_candidate_v1%rowtype;
 f public.studio_premium_offers_candidate_v1%rowtype;
 r public.studio_premium_receipts_candidate_v1%rowtype;
 g public.studio_premium_grants_candidate_v1%rowtype;
 v_now timestamptz;
begin
 if p_order is null or p_owner is null then return 'unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('studio-premium:'||p_order::text,0));
 select * into o from public.studio_premium_orders_candidate_v1 where id=p_order and owner_id=p_owner;
 if not found then return 'unavailable';end if;
 select * into strict f from public.studio_premium_offers_candidate_v1 where id=o.offer_id;
 if f.product_key<>'studio_extra_projects' then return 'unavailable';end if;
 select * into r from public.studio_premium_receipts_candidate_v1 where order_id=p_order;
 select * into g from public.studio_premium_grants_candidate_v1 where order_id=p_order;
 if g.order_id is not null then
  if g.state<>'active' or g.reversed_cents<>0 then return 'blocked';end if;
  if r.order_id is null or r.state<>'confirmed' or r.reversed_cents<>0 or r.provider_payment_id<>g.provider_payment_id then return 'blocked';end if;
  v_now:=clock_timestamp();
  if g.expires_at<=v_now then return 'expired';end if;
  if g.delivered_at>v_now then return 'blocked';end if;
  return 'already_delivered';
 end if;
 if not exists(select 1 from public.studio_premium_controls_candidate_v1 where singleton and checkout_enabled and delivery_enabled) then return 'disabled';end if;
 if r.order_id is null or r.state='pending' then return 'awaiting_confirmation';end if;
 if r.state<>'confirmed' or r.reversed_cents<>0 or r.confirmed_at is null then return 'blocked';end if;
 if public.studio_premium_apply_candidate_v1(p_order,p_owner,r.provider_payment_id,'studio-extra-delivery-v1:'||p_order::text,'deliver',f.price_cents)<>'applied' then
  raise exception 'STUDIO_EXTRA_DELIVERY_UNCONFIRMED';
 end if;
 if not exists(select 1 from public.studio_premium_grants_candidate_v1 where order_id=p_order and state='active' and provider_payment_id=r.provider_payment_id and reversed_cents=0)
 or not public.studio_premium_active_candidate_v1(p_owner,'studio_extra_projects') then
  raise exception 'STUDIO_EXTRA_DELIVERY_UNCONFIRMED';
 end if;
 return 'delivered';
end $$;
revoke all on function public.studio_extra_deliver_candidate_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_extra_deliver_candidate_v1(uuid,uuid) to service_role;
