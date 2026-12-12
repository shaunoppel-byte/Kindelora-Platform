"""Offline schema and staging-only preflight contract tests. Never connects to Cloudflare."""
import hashlib
import pathlib
import sqlite3
import unittest
from contextlib import closing

ROOT = pathlib.Path(__file__).parent
PINS = {
    'member': ('kindelora-reflect-member-staging', '7bd24ce0-7d25-4121-8b83-ab02f9650e91', '8f6ff187e3e1d63903e6e11b608110165fae049e'),
    'reference': ('kindelora-reflect-source-ref-staging', '8d37aa61-d7fd-4eca-b6ae-d414b2b30b72', '576fac496794b4d3d039c0699c34985b12aa5b61'),
    'vault': ('kindelora-reflect-staging', 'f670da2f-3f95-4421-baef-84549a2e80aa', 'c5735812a86cdd9b27ac790b1102e5ddf4c8cc0b'),
}
TABLES = {'member': {'members','member_sessions','plus_customers','plus_subscriptions','plus_complimentary_grants'}, 'reference': {'reflect_source_ref'}, 'vault': {'reflect_vault','reflect_entry','reflect_handoff_v2','reflect_session'}}
INDEXES = {'member': set(), 'reference': {'reflect_source_ref_expiry'}, 'vault': {'reflect_session_expiry','reflect_handoff_v2_expiry'}}

def blob(data):
    return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def script(role):
    data = (ROOT / ('phase2a-staging-'+role+'.sql')).read_bytes()
    if blob(data) != PINS[role][2]:
        raise ValueError('Schema revision mismatch')
    return data.decode('utf-8')

def db(role):
    con = sqlite3.connect(':memory:')
    con.execute('PRAGMA foreign_keys=ON')
    con.executescript(script(role))
    return con

class Review(unittest.TestCase):
    def reject(self, con, sql, rows):
        for row in rows:
            with self.subTest(row=row), self.assertRaises(sqlite3.IntegrityError):
                con.execute(sql, row)
    def test_exact_hashes_and_empty_schema(self):
        for role in PINS:
            with self.subTest(role=role), closing(db(role)) as con:
                for kind, expected in [('table', TABLES[role]), ('index', INDEXES[role])]:
                    actual = {r[0] for r in con.execute("SELECT name FROM sqlite_schema WHERE type=? AND name NOT LIKE 'sqlite_%'", (kind,))}
                    self.assertEqual(actual, expected)
                for name in TABLES[role]:
                    self.assertEqual(con.execute('SELECT count(*) FROM '+name).fetchone()[0],0)
                self.assertEqual(con.execute('PRAGMA integrity_check').fetchone(),('ok',))
                self.assertEqual(con.execute('PRAGMA foreign_key_check').fetchall(),[])
    def test_scripts_are_initial_create_not_repeatable(self):
        for role in PINS:
            with self.subTest(role=role), closing(db(role)) as con:
                with self.assertRaises(sqlite3.OperationalError): con.executescript(script(role))
    def test_vault_recovery_constraints(self):
        with closing(db('vault')) as con:
            sql='INSERT INTO reflect_vault VALUES(?,?,?,?,?)'
            con.execute(sql,('alice','vault',1,b'a'*12,b'b'*48))
            self.reject(con,sql,[(None,'vault',1,b'a'*12,b'b'*48),('bob','vault',2,b'a'*12,b'b'*48),('bob','vault',1,b'a'*11,b'b'*48),('bob','vault',1,b'a'*12,b'b'*47),('bob','vault',1,'a'*12,b'b'*48),('alice','other',1,b'a'*12,b'b'*48)])
    def test_entry_envelope_and_foreign_key(self):
        with closing(db('vault')) as con:
            con.execute('INSERT INTO reflect_vault VALUES(?,?,?,?,?)',('alice','vault',1,b'a'*12,b'b'*48))
            sql='INSERT INTO reflect_entry(owner,entry,revision,deleted,iv,ciphertext) VALUES(?,?,?,?,?,?)'
            con.execute(sql,('alice','entry',1,0,b'a'*12,b'b'*17))
            self.reject(con,sql,[('bob','entry',1,0,b'a'*12,b'b'*17),('alice','new',0,0,b'a'*12,b'b'*17),('alice','new',9007199254740992,0,b'a'*12,b'b'*17),('alice','new',1,0,None,None),('alice','new',1,0,b'a'*12,b'b'*16),('alice','new',1,0,b'a'*12,b'b'*60017),('alice','new',1,1,b'a'*12,b'b'*17),('alice','new',1,2,None,None),('alice','entry',2,0,b'a'*12,b'b'*17)])
            con.execute("UPDATE reflect_entry SET deleted=1,iv=NULL,ciphertext=NULL WHERE owner='alice' AND entry='entry'")
            self.assertEqual(con.execute('SELECT deleted,iv,ciphertext FROM reflect_entry').fetchone(),(1,None,None))
            self.reject(con,sql,[('alice','entry',3,0,b'a'*12,b'b'*17)])
    def test_session_and_reference_constraints(self):
        for role,table,n in [('vault','reflect_handoff_v2',6),('vault','reflect_session',5),('reference','reflect_source_ref',4)]:
            with self.subTest(table=table), closing(db(role)) as con:
                row=['a'*64,'alice','b'*64]+(['c'*64] if n==6 else [])+(['https://vault.example.invalid'] if n>4 else [])+[12345]
                sql='INSERT INTO '+table+' VALUES('+','.join('?'*n)+')'
                con.execute(sql,row)
                self.reject(con,sql,[[k]+row[1:] for k in (None,'g'*64,'a'*63,'A'*64,'a'*64)])
                self.reject(con,sql,[['d'*64]+row[1:-1]+[x] for x in (None,0,-1,1.5,'not-a-time',9007199254740992)])
                self.reject(con,sql,[['d'*64,row[1],'z'*64]+row[3:]])
    def test_synthetic_email_and_member_links(self):
        with closing(db('member')) as con:
            con.execute("INSERT INTO members VALUES('alice','alice@example.invalid','2026-01-01',NULL)")
            sql='INSERT INTO members VALUES(?,?,?,?)'
            self.reject(con,sql,[('bob','bob@example.com',None,None),('bob','alice@example.invalid',None,None),(None,'bob@example.invalid',None,None)])
            con.execute('INSERT INTO member_sessions VALUES(?,?,?)',('a'*64,'alice','2027-01-01T00:00:00Z'))
            self.reject(con,'INSERT INTO member_sessions VALUES(?,?,?)',[('b'*64,'unknown','2027-01-01'),('z'*64,'alice','2027-01-01')])
            con.execute("INSERT INTO plus_customers VALUES('customer','alice')")
            self.reject(con,'INSERT INTO plus_customers VALUES(?,?)',[('other','unknown'),('other','alice')])
            con.execute("INSERT INTO plus_subscriptions VALUES('customer','KIN','active','2027-01-01')")
            self.reject(con,'INSERT INTO plus_subscriptions VALUES(?,?,?,?)',[('unknown','KIN','active','2027-01-01'),('customer','OTHER','active','2027-01-01'),('customer','KIN','trialing','2027-01-01')])
            self.reject(con,'INSERT INTO plus_complimentary_grants VALUES(?,?,?)',[('unknown','KIN',None),('alice','OTHER',None)])
    def test_wrong_schema_role_is_detected_by_inventory(self):
        for role in PINS:
            for wrong in PINS:
                if role==wrong: continue
                with self.subTest(role=role,wrong=wrong), closing(db(wrong)) as con:
                    actual={x[0] for x in con.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
                    self.assertNotEqual(actual,TABLES[role])

# Review decision is strictly a local eligibility predicate, not proof of provider facts.
# Only an operator may verify the evidence behind these fields. No database write path.
def eligible(record):
    try:
        if set(record)!= {'scope','targets','approved','local_review_pass','provider_verified','free_capacity_verified','no_production_bindings_verified','empty_verified','fresh_bookmarks_verified','stop_on_failure'}: return False
        if record['scope']!='one-time-empty-synthetic-staging-schema-only': return False
        if record['targets']!={k:list(v) for k,v in PINS.items()}: return False
        return all(record[k] is True for k in ('approved','local_review_pass','provider_verified','free_capacity_verified','no_production_bindings_verified','empty_verified','fresh_bookmarks_verified','stop_on_failure'))
    except (TypeError,KeyError): return False

class Gate(unittest.TestCase):
    def fixture(self):
        return dict(scope='one-time-empty-synthetic-staging-schema-only',targets={k:list(v) for k,v in PINS.items()},approved=True,local_review_pass=True,provider_verified=True,free_capacity_verified=True,no_production_bindings_verified=True,empty_verified=True,fresh_bookmarks_verified=True,stop_on_failure=True)
    def test_positive_synthetic_evidence(self): self.assertTrue(eligible(self.fixture()))
    def test_all_missing_or_false_evidence_denied(self):
        for key in self.fixture():
            with self.subTest(key=key):
                r=self.fixture(); del r[key]; self.assertFalse(eligible(r))
                r=self.fixture(); r[key]=False; self.assertFalse(eligible(r))
    def test_production_and_extra_scope_denied(self):
        for scope in ('production','real-members','worker-activation','restore','billing'):
            r=self.fixture();r['scope']=scope;self.assertFalse(eligible(r))
        r=self.fixture();r['extra']=True;self.assertFalse(eligible(r))
    def test_target_or_revision_drift_denied(self):
        for role in PINS:
            for i in range(3):
                r=self.fixture();r['targets'][role][i]='wrong';self.assertFalse(eligible(r))
        r=self.fixture();r['targets']['reference']=r['targets']['vault'];self.assertFalse(eligible(r))
    def test_unverified_facts_and_truthy_strings_denied(self):
        for k in ('provider_verified','free_capacity_verified','empty_verified','fresh_bookmarks_verified','no_production_bindings_verified'):
            r=self.fixture();r[k]='true';self.assertFalse(eligible(r))

if __name__=='__main__': unittest.main(verbosity=2)
