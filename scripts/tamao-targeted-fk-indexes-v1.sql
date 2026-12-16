-- Only audited foreign keys on small production tables. No data/policy changes.
-- Abort rather than wait for an active writer; deployment must retry in a quiet window.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
CREATE INDEX IF NOT EXISTS tamao_fk_scale_01_v1 ON public.agenda_appointments (service_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_02_v1 ON public.agenda_services (owner_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_03_v1 ON public.agenda_staff_blocks (staff_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_04_v1 ON public.agenda_payment_holds (service_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_05_v1 ON public.agenda_payment_holds (owner_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_06_v1 ON public.agenda_payment_refunds (payment_attempt_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_07_v1 ON public.mobility_requests (listing_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_08_v1 ON public.network_fee_package_sources_v1_1030 (buyer_user_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_09_v1 ON public.network_fee_package_sources_v1_1030 (referrer_user_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_10_v1 ON public.ads_credit_challenges_v1_1098 (campaign_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_11_v1 ON public.ads_credit_ledger_v1_1097 (topup_id);
CREATE INDEX IF NOT EXISTS tamao_fk_scale_12_v1 ON public.ads_credit_reviews_v1_1098 (campaign_id);
-- Verify exact relation, access method, first key and unrestricted valid index.
DO $verify$
DECLARE e record;
BEGIN
 FOR e IN SELECT * FROM (VALUES
 ('agenda_appointments','service_id','tamao_fk_scale_01_v1'),
 ('agenda_services','owner_id','tamao_fk_scale_02_v1'),
 ('agenda_staff_blocks','staff_id','tamao_fk_scale_03_v1'),
 ('agenda_payment_holds','service_id','tamao_fk_scale_04_v1'),
 ('agenda_payment_holds','owner_id','tamao_fk_scale_05_v1'),
 ('agenda_payment_refunds','payment_attempt_id','tamao_fk_scale_06_v1'),
 ('mobility_requests','listing_id','tamao_fk_scale_07_v1'),
 ('network_fee_package_sources_v1_1030','buyer_user_id','tamao_fk_scale_08_v1'),
 ('network_fee_package_sources_v1_1030','referrer_user_id','tamao_fk_scale_09_v1'),
 ('ads_credit_challenges_v1_1098','campaign_id','tamao_fk_scale_10_v1'),
 ('ads_credit_ledger_v1_1097','topup_id','tamao_fk_scale_11_v1'),
 ('ads_credit_reviews_v1_1098','campaign_id','tamao_fk_scale_12_v1')
 ) v(table_name,column_name,index_name) LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class ix ON ix.oid=i.indexrelid JOIN pg_catalog.pg_class t ON t.oid=i.indrelid JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attnum=i.indkey[0] JOIN pg_catalog.pg_am m ON m.oid=ix.relam WHERE n.nspname='public' AND t.relname=e.table_name AND a.attname=e.column_name AND ix.relname=e.index_name AND m.amname='btree' AND i.indisvalid AND i.indisready AND i.indpred IS NULL AND i.indnkeyatts=1) THEN RAISE EXCEPTION 'INDEX_VERIFICATION_FAILED: %',e.index_name; END IF;
 END LOOP;
END $verify$;
COMMIT;
