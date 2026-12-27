-- Apply after the finance bridge. Only an authenticated owner via the API
-- can retrieve the snapshot, even after a pause or a change of terms.
create function public.studio_publica_contract_v1(p_actor uuid,p_page uuid,p_order uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare doc jsonb;
begin
 if not public.studio_publica_owner_allowed_v1(p_actor) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select jsonb_build_object('orderId',b.order_id,'pageId',b.page_id,'slug',d.slug,'createdAt',o.created_at,
   'productKey',b.product_key,'durationDays',b.duration_days,'grossCents',b.price_cents,
   'terms',b.terms_body,'approvalSha256',b.approval_sha256)
 into doc from public.studio_publica_bindings_v1 b
 join public.studio_publica_pages_v1 d on d.id=b.page_id
 join public.studio_premium_orders_candidate_v1 o on o.id=b.order_id
 where b.page_id=p_page and b.order_id=p_order and d.owner_id=p_actor and o.owner_id=p_actor
 and o.terms_version=b.terms_version
 and b.approval_sha256=encode(sha256(convert_to(b.terms_body,'UTF8')),'hex');
 if doc is null then raise exception 'NOT_FOUND' using errcode='P0002';end if;
 return doc;
end $$;
revoke all on function public.studio_publica_contract_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.studio_publica_contract_v1(uuid,uuid,uuid) to service_role;
