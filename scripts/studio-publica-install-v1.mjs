// Emit one migration body at a time. No database connections or credentials.
// Apply via an atomic migration or psql -1 -v ON_ERROR_STOP=1, never autocommit.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=part=>{
 const text=fs.readFileSync(new URL('../supabase/studio-candidates/studio-publica-'+part+'-v1.sql',import.meta.url),'utf8');
 assert.equal(text.match(/^begin;$/gmi)?.length,1,part);
 assert.equal(text.match(/^commit;$/gmi)?.length,1,part);
 assert.ok(text.trimEnd().endsWith('commit;'));
 return text.slice(text.indexOf('begin;')+6,text.lastIndexOf('commit;')).trim();
};
const check=part=>fs.readFileSync(new URL('./studio-publica-'+part+'-v1.sql',import.meta.url),'utf8');
const finance=source('finance');
const boundaries=['-- Append exact tuples','-- Historical approved consent','-- Refuse installation','-- Receipt delivery uses'].map(marker=>{
 assert.equal(finance.split(marker).length,2,marker);
 return finance.indexOf(marker);
});
const [prices,proof,central,delivery]=boundaries;
assert.ok(prices<proof&&proof<central&&central<delivery);
const localFinance=finance.slice(0,prices)+finance.slice(proof,central)+finance.slice(delivery);
const sharedFinance=finance.slice(prices,proof)+finance.slice(central,delivery);
const settings="set local lock_timeout='3s';\nset local statement_timeout='45s';\nset local search_path=pg_catalog,public;";
const foundation=[settings,check('preflight'),source('storage'),source('journey'),localFinance,
 source('recovery'),source('dispatch'),source('moderation'),check('permissions')].join('\n');
const bridge=[settings,check('bridge-preflight'),sharedFinance,
 'alter table public.studio_publica_control_v1 drop constraint studio_publica_staged_v1;',
 check('bridge-postcheck')].join('\n');
assert.equal((foundation.match(/^create table /gmi)||[]).length,9);
assert.doesNotMatch(foundation,/^(?:create(?: or replace)? function|alter function|alter table|create table) (?!public\.studio_publica_)/gmi);
assert.doesNotMatch(foundation,/drop constraint|alter table public\.%I/i);
assert.equal((sharedFinance.match(/^create or replace function /gmi)||[]).length,12);
for(const body of [foundation,bridge]){
 assert.doesNotMatch(body,/^(?:commit;|begin;|rollback;|truncate\s|drop table|\\)|\bcron\.schedule\(|publica_fixture|fixture_only/im);
}
const phase=process.argv[2];
assert.ok(['foundation','bridge'].includes(phase),'Choose foundation or bridge');
process.stdout.write((phase==='foundation'?foundation:bridge).trimEnd()+'\n');
