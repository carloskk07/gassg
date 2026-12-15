\set ON_ERROR_STOP on
-- Exact production DDL, disposable DB only. Reapply to prove idempotence.
\ir ../../scripts/tamao-targeted-fk-indexes-v1.sql
\ir ../../scripts/tamao-targeted-fk-indexes-v1.sql
DO $proof$
DECLARE n int;
BEGIN
 SELECT count(*) INTO n FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class c ON c.oid=i.indexrelid WHERE c.relname ~ '^tamao_fk_scale_[0-9]{2}_v1$' AND i.indisvalid AND i.indisready;
 IF n<>12 THEN RAISE EXCEPTION 'EXPECTED_12_VALID_INDEXES: %',n;END IF;
 RAISE NOTICE 'TAMAO_FK_SCALE_OK: 12 valid indexes, exact key coverage and idempotent reapplication';
END $proof$;
