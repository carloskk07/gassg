-- Incremental: preserve existing payment, wallet and campaign rules; close null input and per-viewer issuance races.
BEGIN;
CREATE OR REPLACE FUNCTION public.ads_credit_confirm_v1_1098(p_token uuid, p_viewer_hash text, p_visible_ms integer, p_visible_percent integer, p_viewer_user uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE ch public.ads_credit_challenges_v1_1098%ROWTYPE;
 c public.ads_credit_campaigns_v1_1098%ROWTYPE;
 price integer; w public.ads_credit_wallets_v1_1097%ROWTYPE;
 receipt_id uuid; next_balance bigint;
BEGIN
 IF p_token IS NULL OR p_viewer_hash IS NULL OR p_viewer_hash !~ '^[0-9a-f]{64}$'
  OR p_visible_ms IS NULL OR p_visible_ms NOT BETWEEN 1000 AND 60000
  OR p_visible_percent IS NULL OR p_visible_percent NOT BETWEEN 50 AND 100
 THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',false,'charged',false,'reason','invalid_claim');END IF;
 SELECT * INTO ch FROM public.ads_credit_challenges_v1_1098
  WHERE token=p_token FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',false,'charged',false,'reason','unknown_token');END IF;
 IF ch.viewer_hash<>p_viewer_hash
  OR clock_timestamp()<ch.issued_at+interval '1200 milliseconds'
  OR clock_timestamp()>ch.expires_at
 THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',false,'reason','identity_or_time');END IF;
 SELECT * INTO c FROM public.ads_credit_campaigns_v1_1098
  WHERE id=ch.campaign_id FOR UPDATE;
 IF NOT FOUND OR c.status<>'active' OR (p_viewer_user IS NOT NULL AND c.owner_user_id=p_viewer_user)
 THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',false,'reason','not_eligible');END IF;
 SELECT cents_per_view INTO price FROM public.ads_credit_controls_v1_1097
  WHERE singleton AND recharge_enabled AND view_debit_enabled AND evidence_audited;
 IF price IS NULL THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',false,'reason','billing_paused');END IF;
 SELECT * INTO w FROM public.ads_credit_wallets_v1_1097
  WHERE owner_user_id=c.owner_user_id FOR UPDATE;
 IF NOT FOUND OR w.frozen OR w.balance_cents<price
 THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',false,'reason','insufficient_balance');END IF;
 IF EXISTS(SELECT 1 FROM public.ads_credit_view_receipts_v1_1098 WHERE token=p_token)
 THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',false,'reason','replay');END IF;
 IF EXISTS(SELECT 1 FROM public.ads_credit_view_receipts_v1_1098
  WHERE campaign_id=c.id AND viewer_hash=p_viewer_hash
   AND recorded_at>clock_timestamp()-interval '24 hours')
 THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',false,'reason','duplicate_viewer');END IF;
 IF (SELECT count(*) FROM public.ads_credit_view_receipts_v1_1098
  WHERE campaign_id=c.id AND recorded_at>clock_timestamp()-interval '24 hours')>=200
 THEN RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',false,'reason','daily_safety_limit');END IF;
 INSERT INTO public.ads_credit_view_receipts_v1_1098(
  token,campaign_id,owner_user_id,viewer_hash,visible_ms,visible_percent,charged_cents)
 VALUES(p_token,c.id,c.owner_user_id,p_viewer_hash,p_visible_ms,p_visible_percent,price)
 RETURNING id INTO receipt_id;
 UPDATE public.ads_credit_wallets_v1_1097 SET balance_cents=balance_cents-price,
  total_spent_cents=total_spent_cents+price,updated_at=clock_timestamp()
 WHERE owner_user_id=c.owner_user_id RETURNING balance_cents INTO next_balance;
 INSERT INTO public.ads_credit_ledger_v1_1097(
  owner_user_id,event_key,source_view_id,operation,delta_cents,balance_after_cents)
 VALUES(c.owner_user_id,'credit-view:'||receipt_id::text,receipt_id,'view',-price,next_balance);
 -- Stop delivery as soon as the balance cannot cover one more view.
 -- The owner may resume later after a verified top-up.
 IF next_balance<price THEN
  UPDATE public.ads_credit_campaigns_v1_1098 SET
   status='paused',version=version+1,updated_at=clock_timestamp()
   WHERE id=c.id;
 END IF;
 RETURN jsonb_build_object('source','ads_credit_confirm_v1_1098',
  'recognized',true,'charged',true,'chargedCents',price,'balanceCents',next_balance);
END;$function$;
REVOKE ALL ON FUNCTION public.ads_credit_confirm_v1_1098(uuid,text,integer,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ads_credit_confirm_v1_1098(uuid,text,integer,integer,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.ads_credit_issue_v1_1098(p_city text, p_state text, p_viewer_hash text, p_viewer_user uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE c public.ads_credit_campaigns_v1_1098%ROWTYPE; token_id uuid; price integer;
BEGIN
 SELECT cents_per_view INTO price FROM public.ads_credit_controls_v1_1097
  WHERE singleton AND recharge_enabled AND view_debit_enabled AND evidence_audited;
 IF price IS NULL OR length(btrim(coalesce(p_city,''))) NOT BETWEEN 2 AND 100
  OR p_state IS NULL OR p_state !~ '^[A-Z]{2}$' OR p_viewer_hash IS NULL OR p_viewer_hash !~ '^[0-9a-f]{64}$'
 THEN RETURN jsonb_build_object('source','ads_credit_issue_v1_1098',
  'slot',null,'billingEnabled',false,'noCharge',true);END IF;
 -- A viewer's count and issuance must be one serialized transaction.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ads_credit_issue_v1_1098:'||p_viewer_hash,0));
 IF (SELECT count(*) FROM public.ads_credit_challenges_v1_1098
    WHERE viewer_hash=p_viewer_hash AND issued_at>clock_timestamp()-interval '1 hour')>=40
 THEN RETURN jsonb_build_object('source','ads_credit_issue_v1_1098',
  'slot',null,'billingEnabled',false,'noCharge',true);END IF;
 SELECT * INTO c FROM public.ads_credit_campaigns_v1_1098
  WHERE status='active' AND state=p_state AND lower(city)=lower(btrim(p_city))
   AND (p_viewer_user IS NULL OR owner_user_id<>p_viewer_user)
   AND EXISTS(SELECT 1 FROM public.ads_credit_wallets_v1_1097 w
    WHERE w.owner_user_id=ads_credit_campaigns_v1_1098.owner_user_id
     AND NOT w.frozen AND w.balance_cents>=price)
   AND NOT EXISTS(SELECT 1 FROM public.ads_credit_view_receipts_v1_1098 v
    WHERE v.campaign_id=ads_credit_campaigns_v1_1098.id AND v.viewer_hash=p_viewer_hash
    AND v.recorded_at>clock_timestamp()-interval '24 hours')
   -- Defensive pilot cap: even a rotation of addresses cannot consume the
   -- campaign balance without bound in a day. This is NOT a time-based fee.
   AND (SELECT count(*) FROM public.ads_credit_view_receipts_v1_1098 v
    WHERE v.campaign_id=ads_credit_campaigns_v1_1098.id
      AND v.recorded_at>clock_timestamp()-interval '24 hours')<200
  ORDER BY (SELECT count(*) FROM public.ads_credit_view_receipts_v1_1098 v
     WHERE v.campaign_id=ads_credit_campaigns_v1_1098.id
       AND v.recorded_at>clock_timestamp()-interval '24 hours') ASC,
    created_at ASC,id ASC LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('source','ads_credit_issue_v1_1098',
  'slot',null,'billingEnabled',false,'noCharge',true);END IF;
 INSERT INTO public.ads_credit_challenges_v1_1098(campaign_id,viewer_hash)
 VALUES(c.id,p_viewer_hash) RETURNING token INTO token_id;
 RETURN jsonb_build_object('source','ads_credit_issue_v1_1098',
  'slot',jsonb_build_object('campaignId',c.id,'challenge',token_id,
   'label','Patrocinado','advertiser',c.advertiser_name,'title',c.title,
   'description',c.description,'url',c.destination_url,'city',c.city,'state',c.state),
  'billingEnabled',true,'noCharge',false,'pricingMode','prepaid_per_view');
END;$function$;
REVOKE ALL ON FUNCTION public.ads_credit_issue_v1_1098(text,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ads_credit_issue_v1_1098(text,text,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.ads_independent_confirm_v1_884(p_token uuid, p_viewer_hash text, p_visible_ms integer, p_visible_percent integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE v_token record;v_c record;v_count integer;
BEGIN
 IF p_token IS NULL OR p_viewer_hash IS NULL OR p_viewer_hash !~ '^[0-9a-f]{64}$'
   OR p_visible_ms IS NULL OR p_visible_ms NOT BETWEEN 1000 AND 60000
   OR p_visible_percent IS NULL OR p_visible_percent NOT BETWEEN 50 AND 100
 THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','invalid_claim');END IF;
 SELECT * INTO v_token FROM public.ads_independent_challenges_v1_884
 WHERE token=p_token AND viewer_hash=p_viewer_hash FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','not_found');END IF;
 IF clock_timestamp()<v_token.issued_at+interval '1100 milliseconds'
  OR clock_timestamp()>v_token.expires_at
 THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','timing');END IF;
 IF NOT EXISTS(SELECT 1 FROM public.ads_independent_controls_v1_884
   WHERE singleton AND delivery_enabled)
 THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','paused');END IF;
 -- Serialize budget and 30-minute dedup on campaign row, not just the token.
 SELECT * INTO v_c FROM public.ads_independent_campaigns_v1_884
 WHERE id=v_token.campaign_id FOR UPDATE;
 IF NOT FOUND OR v_c.status<>'active' OR v_c.run_ends_at<=clock_timestamp()
 THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','inactive');END IF;
 IF EXISTS(SELECT 1 FROM public.ads_independent_sales_controls_v1_886 WHERE singleton AND sales_enabled)
   AND NOT EXISTS(SELECT 1 FROM public.ads_independent_checkouts_v1_886 ch
     WHERE ch.campaign_id=v_c.id AND ch.status='payment_approved')
 THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','not_paid');END IF;
 IF EXISTS(SELECT 1 FROM public.ads_independent_view_signals_v1_884
    WHERE token=p_token) THEN
  RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','replay');
 END IF;
 IF EXISTS(SELECT 1 FROM public.ads_independent_view_signals_v1_884
    WHERE campaign_id=v_c.id AND viewer_hash=p_viewer_hash
      AND recorded_at>clock_timestamp()-interval '30 minutes')
 THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','duplicate');END IF;
 SELECT count(*) INTO v_count FROM public.ads_independent_view_signals_v1_884
   WHERE campaign_id=v_c.id;
 IF v_count>=floor(v_c.budget_cents*1000.0/v_c.cpm_cents)
   AND NOT EXISTS(SELECT 1 FROM public.ads_independent_checkouts_v1_886 ch
    WHERE ch.campaign_id=v_c.id AND ch.status='payment_approved')
 THEN RETURN jsonb_build_object('countedForDiagnostics',false,'billable',false,'reason','budget_cap');END IF;
 INSERT INTO public.ads_independent_view_signals_v1_884(
  token,campaign_id,viewer_hash,visible_ms,visible_percent
 ) VALUES(p_token,v_c.id,p_viewer_hash,p_visible_ms,p_visible_percent);
 RETURN jsonb_build_object('countedForDiagnostics',true,'billable',false,
   'independentlyAudited',false,'reason','viewability_reported');
END;
$function$;
REVOKE ALL ON FUNCTION public.ads_independent_confirm_v1_884(uuid,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ads_independent_confirm_v1_884(uuid,text,integer,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.ads_independent_issue_v1_884(p_city text, p_state text, p_viewer_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE v_c record; v_token uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.ads_independent_controls_v1_884
    WHERE singleton AND delivery_enabled)
    OR length(btrim(coalesce(p_city,''))) NOT BETWEEN 2 AND 100
    OR p_state IS NULL OR p_state !~ '^[A-Z]{2}$' OR
    p_viewer_hash IS NULL OR p_viewer_hash !~ '^[0-9a-f]{64}$'
 THEN RETURN jsonb_build_object('source','ads_independent_issue_v1_884',
    'slot',null,'billingEnabled',false,'noCharge',true);END IF;
 -- Bound issuance per keyed viewer without storing IP address or user-agent.
 -- A viewer's count and issuance must be one serialized transaction.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ads_independent_issue_v1_884:'||p_viewer_hash,0));
 IF (SELECT count(*) FROM public.ads_independent_challenges_v1_884
       WHERE viewer_hash=p_viewer_hash AND issued_at>clock_timestamp()-interval '1 hour')>=60
 THEN RETURN jsonb_build_object('source','ads_independent_issue_v1_884',
    'slot',null,'billingEnabled',false,'noCharge',true);END IF;
 SELECT c.* INTO v_c FROM public.ads_independent_campaigns_v1_884 c
 WHERE c.status='active' AND c.run_started_at<=clock_timestamp()
   AND c.run_ends_at>clock_timestamp()
   AND c.state=p_state AND lower(c.city)=lower(btrim(p_city))
   AND (
     EXISTS(SELECT 1 FROM public.ads_independent_checkouts_v1_886 ch
       WHERE ch.campaign_id=c.id AND ch.status='payment_approved')
     OR (NOT EXISTS(SELECT 1 FROM public.ads_independent_sales_controls_v1_886
        WHERE singleton AND sales_enabled)
       AND NOT EXISTS(SELECT 1 FROM public.ads_independent_checkouts_v1_886 ch
         WHERE ch.campaign_id=c.id)
       AND (SELECT count(*) FROM public.ads_independent_view_signals_v1_884 v
         WHERE v.campaign_id=c.id)<floor(c.budget_cents*1000.0/c.cpm_cents))
   )
 ORDER BY (SELECT count(*) FROM public.ads_independent_view_signals_v1_884 v
         WHERE v.campaign_id=c.id) ASC,c.run_started_at ASC,c.id
 LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('source','ads_independent_issue_v1_884',
    'slot',null,'billingEnabled',false,'noCharge',true);END IF;
 INSERT INTO public.ads_independent_challenges_v1_884(campaign_id,viewer_hash)
 VALUES(v_c.id,p_viewer_hash) RETURNING token INTO v_token;
 RETURN jsonb_build_object('source','ads_independent_issue_v1_884',
  'slot',jsonb_build_object('campaignId',v_c.id,'challenge',v_token,
    'label','Patrocinado','advertiser',v_c.advertiser_name,'title',v_c.title,
    'description',v_c.description,'url',v_c.destination_url,'city',v_c.city,'state',v_c.state),
  'billingEnabled',false,'noCharge',true,'independentlyAudited',false);
END;
$function$;
REVOKE ALL ON FUNCTION public.ads_independent_issue_v1_884(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ads_independent_issue_v1_884(text,text,text) TO service_role;
COMMIT;
