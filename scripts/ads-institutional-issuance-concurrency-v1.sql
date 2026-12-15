-- Preserve existing function ownership and ACL; no change to paid Ads.
CREATE OR REPLACE FUNCTION public.ads_institutional_issue_v1_916(
 p_city text,p_state text,p_viewer_hash text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $fn$
DECLARE c record; v_token uuid;
BEGIN
 IF lower(btrim(coalesce(p_city,'')))<>'são gabriel' OR p_state IS DISTINCT FROM 'RS'
    OR p_viewer_hash IS NULL OR p_viewer_hash !~ '^[0-9a-f]{64}
 THEN RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',null,'noCharge',true,'billingEnabled',false);END IF;
 -- Serialize only requests for the same viewer; the limit and insert are atomic.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ads-institutional-issue:'||p_viewer_hash,0));
 IF (SELECT count(*) FROM public.ads_institutional_challenges_v1_916
   WHERE viewer_hash=p_viewer_hash AND issued_at>clock_timestamp()-interval '1 hour')>=60
 THEN RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',null,'noCharge',true,'billingEnabled',false);END IF;
 SELECT c0.* INTO c FROM public.ads_institutional_campaigns_v1_916 c0
 WHERE c0.status='active' AND c0.run_ends_at>clock_timestamp()
   AND c0.run_started_at<=clock_timestamp()
   AND (SELECT count(*) FROM public.ads_institutional_signals_v1_916 s
      WHERE s.campaign_id=c0.id)<c0.view_limit
 ORDER BY (SELECT count(*) FROM public.ads_institutional_signals_v1_916 s
      WHERE s.campaign_id=c0.id),c0.created_at,c0.id LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',null,'noCharge',true,'billingEnabled',false);END IF;
 INSERT INTO public.ads_institutional_challenges_v1_916(campaign_id,viewer_hash)
 VALUES(c.id,p_viewer_hash) RETURNING token INTO v_token;
 RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',jsonb_build_object('campaignId',c.id,'challenge',v_token,
   'label','Institucional','advertiser','TAMÃO',
   'title',c.title,'description',c.description,'url',c.destination_url,
   'city',c.city,'state',c.state),'noCharge',true,'billingEnabled',false,
  'independentlyAudited',false);
END;$fn$;

 THEN RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',null,'noCharge',true,'billingEnabled',false);END IF;
 IF (SELECT count(*) FROM public.ads_institutional_challenges_v1_916
   WHERE viewer_hash=p_viewer_hash AND issued_at>clock_timestamp()-interval '1 hour')>=60
 THEN RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',null,'noCharge',true,'billingEnabled',false);END IF;
 SELECT c0.* INTO c FROM public.ads_institutional_campaigns_v1_916 c0
 WHERE c0.status='active' AND c0.run_ends_at>clock_timestamp()
   AND c0.run_started_at<=clock_timestamp()
   AND (SELECT count(*) FROM public.ads_institutional_signals_v1_916 s
      WHERE s.campaign_id=c0.id)<c0.view_limit
 ORDER BY (SELECT count(*) FROM public.ads_institutional_signals_v1_916 s
      WHERE s.campaign_id=c0.id),c0.created_at,c0.id LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',null,'noCharge',true,'billingEnabled',false);END IF;
 INSERT INTO public.ads_institutional_challenges_v1_916(campaign_id,viewer_hash)
 VALUES(c.id,p_viewer_hash) RETURNING token INTO v_token;
 RETURN jsonb_build_object('source','ads_institutional_issue_v1_916',
  'slot',jsonb_build_object('campaignId',c.id,'challenge',v_token,
   'label','Institucional','advertiser','TAMÃO',
   'title',c.title,'description',c.description,'url',c.destination_url,
   'city',c.city,'state',c.state),'noCharge',true,'billingEnabled',false,
  'independentlyAudited',false);
END;$fn$;

REVOKE ALL ON FUNCTION public.ads_institutional_issue_v1_916(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ads_institutional_issue_v1_916(text,text,text) TO service_role;
