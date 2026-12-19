"""Disposable SQLite reference proof; not a PostgreSQL migration or payment system."""
import sqlite3, tempfile, threading, json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

SCHEMA = '''
PRAGMA foreign_keys=ON;
CREATE TABLE quote(id TEXT PRIMARY KEY, owner TEXT NOT NULL, gross INTEGER NOT NULL CHECK(gross>0), terms TEXT NOT NULL, expires INTEGER NOT NULL, items TEXT NOT NULL);
CREATE TABLE intent(id INTEGER PRIMARY KEY, quote_id TEXT UNIQUE NOT NULL REFERENCES quote(id), owner TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('open','cancelled')));
CREATE TABLE request(owner TEXT, request_id TEXT, fingerprint TEXT NOT NULL, intent_id INTEGER NOT NULL REFERENCES intent(id), PRIMARY KEY(owner,request_id));
CREATE TABLE reservation(owner TEXT, item TEXT, intent_id INTEGER NOT NULL REFERENCES intent(id), PRIMARY KEY(owner,item));
'''

def connect(path):
    db=sqlite3.connect(path,timeout=10,isolation_level=None)
    db.execute('PRAGMA foreign_keys=ON')
    return db

def confirm(path,owner,request_id,quote_id,gross,terms,now,fail=False):
    # owner is a trusted fixture, not a claim from a web client.
    db=connect(path)
    fingerprint=json.dumps([quote_id,gross,terms],separators=(',',':'))
    try:
        db.execute('BEGIN IMMEDIATE')
        q=db.execute('SELECT owner,gross,terms,expires,items FROM quote WHERE id=? AND owner=?',(quote_id,owner)).fetchone()
        if not q: return ('not_found',None)
        old=db.execute('SELECT fingerprint,intent_id FROM request WHERE owner=? AND request_id=?',(owner,request_id)).fetchone()
        if old: return ('replay',old[1]) if old[0]==fingerprint else ('conflict',None)
        if q[1]!=gross or q[2]!=terms: return ('consent_mismatch',None)
        existing=db.execute('SELECT id,state FROM intent WHERE quote_id=?',(quote_id,)).fetchone()
        if existing:
            if existing[1]=='cancelled': return ('consumed',None)
            ident=existing[0]; state='replay'
        else:
            if now>=q[3]: return ('expired',None)
            items=json.loads(q[4])
            if not items or len(items)!=len(set(items)): return ('invalid_items',None)
            if any(db.execute('SELECT 1 FROM reservation WHERE owner=? AND item=?',(owner,x)).fetchone() for x in items): return ('overlap',None)
            ident=db.execute("INSERT INTO intent(quote_id,owner,state) VALUES(?,?,'open')",(quote_id,owner)).lastrowid
            db.executemany('INSERT INTO reservation VALUES(?,?,?)',[(owner,x,ident) for x in items]); state='created'
        db.execute('INSERT INTO request VALUES(?,?,?,?)',(owner,request_id,fingerprint,ident))
        if fail: raise RuntimeError('injected_failure')
        db.commit(); return (state,ident)
    finally:
        if db.in_transaction: db.rollback()
        db.close()

def cancel(path,owner,ident):
    db=connect(path)
    try:
        db.execute('BEGIN IMMEDIATE')
        if not db.execute('SELECT 1 FROM intent WHERE owner=? AND id=?',(owner,ident)).fetchone(): return False
        db.execute("UPDATE intent SET state='cancelled' WHERE id=? AND owner=?",(ident,owner))
        db.execute('DELETE FROM reservation WHERE intent_id=? AND owner=?',(ident,owner)); db.commit(); return True
    finally:
        if db.in_transaction: db.rollback()
        db.close()

def run():
    checks=[]
    def check(name,ok):
        if not ok: raise AssertionError(name)
        checks.append(name)
    with tempfile.TemporaryDirectory(prefix='tamao-cart-') as tmp:
        path=Path(tmp)/'proof.sqlite'; db=connect(path); db.executescript(SCHEMA)
        for ident,owner,items,expiry in [('q1','a',['alpha','beta'],100),('q2','a',['beta','gamma'],100),('q3','b',['alpha'],100),('q4','a',['delta'],100),('q5','a',['epsilon'],10)]:
            db.execute('INSERT INTO quote VALUES(?,?,?,?,?,?)',(ident,owner,539,'v1',expiry,json.dumps(items)))
        db.close()
        def call(owner,req,quote,**kw): return confirm(path,owner,req,quote,kw.get('gross',539),kw.get('terms','v1'),kw.get('now',20),kw.get('fail',False))
        def race(a,b):
            barrier=threading.Barrier(2)
            def worker(args): barrier.wait(timeout=5); return call(*args)
            with ThreadPoolExecutor(2) as pool: return list(pool.map(worker,[a,b]))
        check('foreign quote denied',call('b','x','q1')[0]=='not_found')
        check('wrong gross denied',call('a','x','q1',gross=1)[0]=='consent_mismatch')
        check('wrong terms denied',call('a','x','q1',terms='v2')[0]=='consent_mismatch')
        check('expired quote denied',call('a','x','q5')[0]=='expired')
        results=race(('a','r1','q1'),('a','r2','q1'))
        check('concurrent same quote single intent',sorted(x[0] for x in results)==['created','replay'] and results[0][1]==results[1][1]); ident=results[0][1]
        check('persistent replay across connections',call('a','r1','q1')==('replay',ident))
        check('same request conflict',call('a','r1','q2')[0]=='conflict')
        check('overlapping item blocked',call('a','r3','q2')[0]=='overlap')
        check('other account independent',call('b','r1','q3')[0]=='created')
        check('foreign cancellation denied',not cancel(path,'b',ident))
        check('owner cancellation',cancel(path,'a',ident))
        check('cancelled quote consumed',call('a','r4','q1')[0]=='consumed')
        check('prior request never creates again',call('a','r1','q1')==('replay',ident))
        check('released items can be reserved',call('a','r3','q2')[0]=='created')
        try: call('a','r5','q4',fail=True)
        except RuntimeError: pass
        else: raise AssertionError('injection failed')
        db=connect(path)
        check('rollback intent',db.execute("SELECT count(*) FROM intent WHERE quote_id='q4'").fetchone()[0]==0)
        check('rollback reservation',db.execute("SELECT count(*) FROM reservation WHERE item='delta'").fetchone()[0]==0)
        check('rollback request',db.execute("SELECT count(*) FROM request WHERE request_id='r5'").fetchone()[0]==0)
        db.close()
        check('retry after rollback',call('a','r5','q4')[0]=='created')
        db=connect(path)
        check('foreign keys consistent',not db.execute('PRAGMA foreign_key_check').fetchall())
        check('database integrity',db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'); db.close()
    check('disposable database removed',not path.exists())
    return {'passed':len(checks),'checks':checks,'engine':sqlite3.sqlite_version,'productionAuthorized':False,'postgresAcceptance':False}

if __name__=='__main__': print(json.dumps(run(),indent=2))
