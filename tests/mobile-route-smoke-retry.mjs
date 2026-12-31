import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('../scripts/mobile-route-smoke.sh',import.meta.url));
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'tamao-smoke-test-'));
const mock=path.join(temporary,'chrome');
const count=path.join(temporary,'count');
const profiles=path.join(temporary,'profiles');
const dom=path.join(temporary,'merchants.html');
try{
 fs.writeFileSync(mock,[
  '#!/usr/bin/env bash','set -euo pipefail',
  'n=0; if [[ -f "$MOCK_COUNT" ]]; then read -r n < "$MOCK_COUNT"; fi',
  'n=$((n+1)); echo "$n" > "$MOCK_COUNT"',
  'for arg in "$@"; do case "$arg" in --user-data-dir=*) echo "$arg" | cut -d= -f2- >> "$MOCK_PROFILES";; esac; done',
  'case "$MOCK_MODE" in',
  ' retry) if [[ "$n" -eq 1 ]]; then printf "incomplete"; exit 124; fi ;;',
  ' kill) if [[ "$n" -eq 1 ]]; then exit 137; fi ;;',
  ' timeout) printf "incomplete"; exit 124 ;;',
  ' error) exit 7 ;;',
  ' empty) exit 0 ;;',
  'esac',
  'printf "<html>Valid fixture, assertions remain in Audit</html>"'
 ].join('\n')+'\n',{mode:0o755});
 const run=(mode,route='merchants')=>{
  fs.rmSync(count,{force:true});fs.rmSync(profiles,{force:true});
  const r=spawnSync('bash',[script,mock,route,temporary],{encoding:'utf8',env:{...process.env,MOCK_MODE:mode,MOCK_COUNT:count,MOCK_PROFILES:profiles}});
  return {status:r.status,stdout:r.stdout+r.stderr,attempts:fs.existsSync(count)?Number(fs.readFileSync(count,'utf8')):0,
   used:fs.existsSync(profiles)?fs.readFileSync(profiles,'utf8').trim().split('\n'):[]};
 };
 let r=run('good');assert.equal(r.status,0);assert.equal(r.attempts,1);assert.match(fs.readFileSync(dom,'utf8'),/Valid fixture/);
 r=run('retry');assert.equal(r.status,0);assert.equal(r.attempts,2);assert.match(r.stdout,/retrying once/);assert.equal(new Set(r.used).size,2);
 assert.ok(r.used.every(p=>!fs.existsSync(p)));assert.doesNotMatch(fs.readFileSync(dom,'utf8'),/incomplete/);
 r=run('kill');assert.equal(r.status,0);assert.equal(r.attempts,2);
 r=run('timeout');assert.equal(r.status,124);assert.equal(r.attempts,2);assert.equal(fs.existsSync(dom),false);
 r=run('error');assert.equal(r.status,7);assert.equal(r.attempts,1);assert.equal(fs.existsSync(dom),false);
 r=run('empty');assert.equal(r.status,1);assert.equal(r.attempts,1);assert.equal(fs.existsSync(dom),false);
 r=run('good','bad-route');assert.equal(r.status,2);assert.equal(r.attempts,0);
 console.log('Mobile route smoke: isolated profiles, one timeout retry, permanent failures and empty DOM rejected.');
}finally{fs.rmSync(temporary,{recursive:true,force:true});}
