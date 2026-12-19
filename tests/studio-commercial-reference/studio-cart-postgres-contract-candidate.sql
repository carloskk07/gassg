-- PRIVATE CANDIDATE. PostgreSQL 17 disposable proof only.
-- psql -X -v ON_ERROR_STOP=1 ... -f studio-cart-postgres-contract-candidate.sql
-- Requires database tamao_cart_test, owner tamao_test_admin, TCP 127.0.0.1,
-- and session marker SET tamao.disposable = 'cart_test'.
-- All objects and fixture data are rolled back at the end. No PSP or Supabase connection.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'tamao_cart_test'
 OR current_user <> 'tamao_test_admin'
 OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1'
 OR current_setting('tamao.disposable',true) IS DISTINCT FROM 'cart_test'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
END $guard$;
CREATE SCHEMA studio_cart_proof;
REVOKE ALL ON SCHEMA studio_cart_proof FROM PUBLIC;
SET LOCAL search_path=pg_catalog;
CREATE TABLE studio_cart_proof.account(owner_id uuid PRIMARY KEY);
-- Trusted fixture publishes a canonical snapshot for each sorted selection.
-- Server pricing, quote issuance, authentication and session verification are external.
CREATE TABLE studio_cart_proof.offer_set(
 selection text[] PRIMARY KEY,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 active boolean NOT NULL
);
CREATE TABLE studio_cart_proof.quote(
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES studio_cart_proof.account,
 selection text[] NOT NULL REFERENCES studio_cart_proof.offer_set,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 gross_cents integer NOT NULL CHECK(gross_cents BETWEEN 1 AND 100000),
 terms_version text NOT NULL,
 created_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '15 minutes'),
 UNIQUE(owner_id,id)
);
CREATE TABLE studio_cart_proof.intent(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL,
 quote_id uuid NOT NULL UNIQUE, state text NOT NULL DEFAULT 'intent_only'
 CHECK(state IN ('intent_only','cancelled')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,id), FOREIGN KEY(owner_id,quote_id) REFERENCES studio_cart_proof.quote(owner_id,id)
);
CREATE TABLE studio_cart_proof.request(
 owner_id uuid NOT NULL, request_id uuid NOT NULL,
 fingerprint jsonb NOT NULL, intent_id uuid NOT NULL,
 PRIMARY KEY(owner_id,request_id),
 FOREIGN KEY(owner_id,intent_id) REFERENCES studio_cart_proof.intent(owner_id,id)
);
CREATE TABLE studio_cart_proof.reservation(
 owner_id uuid NOT NULL, product_key text NOT NULL, intent_id uuid NOT NULL,
 PRIMARY KEY(owner_id,product_key),
 FOREIGN KEY(owner_id,intent_id) REFERENCES studio_cart_proof.intent(owner_id,id)
);
CREATE FUNCTION studio_cart_proof.result(p_status text,p_intent uuid DEFAULT NULL,p_state text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('status',p_status,'intentId',p_intent,'state',p_state,
 'checkoutAuthorized',false,'grantAuthorized',false,'productionAuthorized',false)
$$;
CREATE FUNCTION studio_cart_proof.confirm(p_owner uuid,p_request uuid,p_quote uuid,p_gross integer,p_terms text,p_accepted boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE q studio_cart_proof.quote%ROWTYPE;
 i studio_cart_proof.intent%ROWTYPE;
 previous studio_cart_proof.request%ROWTYPE;
 o studio_cart_proof.offer_set%ROWTYPE;
 fingerprint jsonb;
 product text;
 now_at timestamptz;
BEGIN
 IF p_owner IS NULL OR p_request IS NULL OR p_quote IS NULL OR p_gross IS NULL
 OR p_gross NOT BETWEEN 1 AND 100000 OR p_terms IS NULL OR p_accepted IS DISTINCT FROM true
 THEN RETURN studio_cart_proof.result('invalid_request'); END IF;
 -- Serialize all cart changes for the owner. No lock is derived from a client-supplied hash.
 PERFORM 1 FROM studio_cart_proof.account WHERE owner_id=p_owner FOR UPDATE;
 IF NOT FOUND THEN RETURN studio_cart_proof.result('not_found'); END IF;
 SELECT * INTO q FROM studio_cart_proof.quote WHERE id=p_quote AND owner_id=p_owner FOR SHARE;
 IF NOT FOUND THEN RETURN studio_cart_proof.result('not_found'); END IF;
 fingerprint:=jsonb_build_array(p_quote,p_gross,p_terms);
 SELECT * INTO previous FROM studio_cart_proof.request WHERE owner_id=p_owner AND request_id=p_request;
 IF FOUND THEN
  IF previous.fingerprint IS DISTINCT FROM fingerprint THEN RETURN studio_cart_proof.result('request_conflict'); END IF;
  SELECT * INTO STRICT i FROM studio_cart_proof.intent WHERE owner_id=p_owner AND id=previous.intent_id;
  RETURN studio_cart_proof.result('intent_exists',i.id,i.state);
 END IF;
 IF q.gross_cents IS DISTINCT FROM p_gross OR q.terms_version IS DISTINCT FROM p_terms
 THEN RETURN studio_cart_proof.result('consent_mismatch'); END IF;
 SELECT * INTO i FROM studio_cart_proof.intent WHERE owner_id=p_owner AND quote_id=p_quote;
 IF FOUND THEN
  IF i.state='cancelled' THEN RETURN studio_cart_proof.result('quote_consumed'); END IF;
  INSERT INTO studio_cart_proof.request VALUES(p_owner,p_request,fingerprint,i.id);
  RETURN studio_cart_proof.result('intent_exists',i.id,i.state);
 END IF;
 -- Lock the active pricing snapshot until the intent transaction commits.
 SELECT * INTO o FROM studio_cart_proof.offer_set WHERE selection=q.selection FOR SHARE;
 IF NOT FOUND OR o.active IS DISTINCT FROM true OR o.snapshot IS DISTINCT FROM q.snapshot
 THEN RETURN studio_cart_proof.result('offer_changed'); END IF;
 now_at:=clock_timestamp();
 IF now_at<q.created_at OR now_at>=q.expires_at THEN RETURN studio_cart_proof.result('quote_expired'); END IF;
 IF array_ndims(q.selection) IS DISTINCT FROM 1 OR cardinality(q.selection) NOT BETWEEN 1 AND 10
 OR array_position(q.selection,NULL) IS NOT NULL
 OR q.selection IS DISTINCT FROM ARRAY(SELECT DISTINCT x FROM unnest(q.selection) AS u(x) ORDER BY x)
 OR EXISTS(SELECT 1 FROM unnest(q.selection) AS u(x) WHERE x !~ '^[a-z][a-z0-9_]{1,79}$')
 THEN RETURN studio_cart_proof.result('invalid_selection'); END IF;
 IF EXISTS(SELECT 1 FROM studio_cart_proof.reservation WHERE owner_id=p_owner AND product_key=ANY(q.selection))
 THEN RETURN studio_cart_proof.result('overlapping_intent'); END IF;
 INSERT INTO studio_cart_proof.intent(owner_id,quote_id) VALUES(p_owner,p_quote) RETURNING * INTO i;
 FOREACH product IN ARRAY q.selection LOOP
  INSERT INTO studio_cart_proof.reservation VALUES(p_owner,product,i.id);
 END LOOP;
 INSERT INTO studio_cart_proof.request VALUES(p_owner,p_request,fingerprint,i.id);
 RETURN studio_cart_proof.result('intent_created',i.id,i.state);
END $$;
CREATE FUNCTION studio_cart_proof.cancel(p_owner uuid,p_intent uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM studio_cart_proof.account WHERE owner_id=p_owner FOR UPDATE;
 IF NOT FOUND THEN RETURN studio_cart_proof.result('not_found'); END IF;
 UPDATE studio_cart_proof.intent SET state='cancelled' WHERE owner_id=p_owner AND id=p_intent;
 IF NOT FOUND THEN RETURN studio_cart_proof.result('not_found'); END IF;
 DELETE FROM studio_cart_proof.reservation WHERE owner_id=p_owner AND intent_id=p_intent;
 RETURN studio_cart_proof.result('cancelled',p_intent,'cancelled');
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA studio_cart_proof FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA studio_cart_proof FROM PUBLIC;
-- Single-connection assertions. Actual parallel-session tests remain a separate gate.
DO $tests$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 q1 uuid:=gen_random_uuid(); q2 uuid:=gen_random_uuid(); q3 uuid:=gen_random_uuid(); q4 uuid:=gen_random_uuid();
 r1 uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid(); r3 uuid:=gen_random_uuid();
 i uuid; v jsonb; stamp timestamptz:=clock_timestamp();
BEGIN
 INSERT INTO studio_cart_proof.account VALUES(a),(b);
 INSERT INTO studio_cart_proof.offer_set VALUES
 (ARRAY['alpha','beta'],'{"v":1}',true),
 (ARRAY['beta','gamma'],'{"v":1}',true),
 (ARRAY['delta'],'{"v":1}',true);
 INSERT INTO studio_cart_proof.quote VALUES
 (q1,a,ARRAY['alpha','beta'],'{"v":1}',539,'t1',stamp,stamp+interval '15 minutes'),
 (q2,a,ARRAY['beta','gamma'],'{"v":1}',539,'t1',stamp,stamp+interval '15 minutes'),
 (q3,b,ARRAY['alpha','beta'],'{"v":1}',539,'t1',stamp,stamp+interval '15 minutes'),
 (q4,a,ARRAY['delta'],'{"v":1}',539,'t1',stamp-interval '16 minutes',stamp-interval '1 minute');
 IF studio_cart_proof.confirm(b,r1,q1,539,'t1',true)->>'status'<>'not_found' THEN RAISE EXCEPTION 'foreign owner'; END IF;
 IF studio_cart_proof.confirm(a,r1,q1,538,'t1',true)->>'status'<>'consent_mismatch' THEN RAISE EXCEPTION 'wrong gross'; END IF;
 IF studio_cart_proof.confirm(a,r1,q1,539,'t1',NULL)->>'status'<>'invalid_request' THEN RAISE EXCEPTION 'null consent'; END IF;
 IF studio_cart_proof.confirm(a,r1,q4,539,'t1',true)->>'status'<>'quote_expired' THEN RAISE EXCEPTION 'expiry'; END IF;
 v:=studio_cart_proof.confirm(a,r1,q1,539,'t1',true);
 IF v->>'status'<>'intent_created' OR v->>'checkoutAuthorized'<>'false' THEN RAISE EXCEPTION 'creation'; END IF;
 i:=(v->>'intentId')::uuid;
 IF studio_cart_proof.confirm(a,r1,q1,539,'t1',true)->>'intentId'<>i::text THEN RAISE EXCEPTION 'replay'; END IF;
 IF studio_cart_proof.confirm(a,r2,q1,539,'t1',true)->>'intentId'<>i::text THEN RAISE EXCEPTION 'second request'; END IF;
 IF studio_cart_proof.confirm(a,r1,q2,539,'t1',true)->>'status'<>'request_conflict' THEN RAISE EXCEPTION 'conflicting replay'; END IF;
 IF studio_cart_proof.confirm(a,r3,q2,539,'t1',true)->>'status'<>'overlapping_intent' THEN RAISE EXCEPTION 'overlap'; END IF;
 IF studio_cart_proof.confirm(b,r1,q3,539,'t1',true)->>'status'<>'intent_created' THEN RAISE EXCEPTION 'owner isolation'; END IF;
 IF studio_cart_proof.cancel(b,i)->>'status'<>'not_found' THEN RAISE EXCEPTION 'foreign cancel'; END IF;
 IF studio_cart_proof.cancel(a,i)->>'status'<>'cancelled' THEN RAISE EXCEPTION 'cancel'; END IF;
 IF studio_cart_proof.confirm(a,r1,q1,539,'t1',true)->>'state'<>'cancelled' THEN RAISE EXCEPTION 'cancelled replay'; END IF;
 IF studio_cart_proof.confirm(a,gen_random_uuid(),q1,539,'t1',true)->>'status'<>'quote_consumed' THEN RAISE EXCEPTION 'consumed'; END IF;
 UPDATE studio_cart_proof.offer_set SET snapshot='{"v":2}' WHERE selection=ARRAY['beta','gamma'];
 IF studio_cart_proof.confirm(a,r3,q2,539,'t1',true)->>'status'<>'offer_changed' THEN RAISE EXCEPTION 'offer change'; END IF;
 UPDATE studio_cart_proof.offer_set SET snapshot='{"v":1}' WHERE selection=ARRAY['beta','gamma'];
 BEGIN
  IF studio_cart_proof.confirm(a,r3,q2,539,'t1',true)->>'status'<>'intent_created' THEN RAISE EXCEPTION 'retry failed'; END IF;
  RAISE EXCEPTION USING ERRCODE='P1234',MESSAGE='injected rollback';
 EXCEPTION WHEN SQLSTATE 'P1234' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM studio_cart_proof.intent WHERE quote_id=q2)
 OR EXISTS(SELECT 1 FROM studio_cart_proof.reservation WHERE owner_id=a)
 OR EXISTS(SELECT 1 FROM studio_cart_proof.request WHERE owner_id=a AND request_id=r3)
 THEN RAISE EXCEPTION 'rollback incomplete'; END IF;
 IF studio_cart_proof.confirm(a,r3,q2,539,'t1',true)->>'status'<>'intent_created' THEN RAISE EXCEPTION 'retry after rollback'; END IF;
 RAISE NOTICE 'PASS_CART_POSTGRES_SEQUENTIAL_ASSERTIONS';
END $tests$;
ROLLBACK;
-- No persistent fixture schema remains. No actual concurrent connections exercised here.
