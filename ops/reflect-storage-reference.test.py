"""Synthetic local SQLite durability/constraint tests; no production DB."""
import sqlite3
import tempfile
import unittest
from pathlib import Path
SCHEMA = Path(__file__).with_name("reflect-storage-reference.sql").read_text()
class Storage(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "fixture.sqlite"
        self.db = sqlite3.connect(self.path)
        self.db.executescript(SCHEMA)
    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()
    def insert(self, vault="v", entry="a"):
        return self.db.execute("INSERT INTO reflect_envelopes VALUES (?,?,1,0,1,?,?) ON CONFLICT(vault_id,entry_id) DO NOTHING",(vault,entry,"01"*12,"ab"*20)).rowcount
    def update(self, expected, vault="v"):
        return self.db.execute("UPDATE reflect_envelopes SET revision=revision+1,ciphertext=? WHERE vault_id=? AND entry_id='a' AND revision=? AND deleted=0",("cd"*20,vault,expected)).rowcount
    def delete(self, expected):
        return self.db.execute("UPDATE reflect_envelopes SET revision=revision+1,deleted=1,key_version=NULL,iv=NULL,ciphertext=NULL WHERE vault_id='v' AND entry_id='a' AND revision=? AND deleted=0",(expected,)).rowcount
    def test_reopen(self):
        self.assertEqual(self.insert(),1)
        self.db.commit()
        self.db.close()
        self.db=sqlite3.connect(self.path)
        self.assertEqual(self.db.execute("SELECT ciphertext FROM reflect_envelopes WHERE vault_id='v'").fetchone()[0],"ab"*20)
    def test_revision_and_replay(self):
        self.insert()
        self.assertEqual(self.insert(),0)
        self.assertEqual(self.update(1),1)
        self.assertEqual(self.update(1),0)
        self.assertEqual(self.update(2,"other"),0)
    def test_tombstone(self):
        self.insert()
        self.assertEqual(self.delete(0),0)
        self.assertEqual(self.delete(1),1)
        self.assertEqual(self.insert(),0)
        self.assertEqual(self.update(2),0)
        self.assertEqual(self.db.execute("SELECT revision,deleted,key_version,iv,ciphertext FROM reflect_envelopes").fetchone(),(2,1,None,None,None))
    def test_scoping(self):
        self.insert()
        self.insert("other")
        self.assertEqual(self.update(1),1)
        self.assertEqual(self.db.execute("SELECT revision FROM reflect_envelopes WHERE vault_id='other'").fetchone()[0],1)
    def test_constraints(self):
        for row in [("v","a",1,0,None,None,None),("v","a",1,0,1,"zz"*12,"ab"*20),("v","a",1,0,1,"01"*12,"plaintext"),("v","a",1,1,1,"01"*12,"ab"*20)]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute("INSERT INTO reflect_envelopes VALUES (?,?,?,?,?,?,?)",row)
    def test_recovery_record(self):
        self.db.execute("INSERT INTO reflect_recovery_records VALUES (?,?,?,?)",("v",1,"01"*12,"ab"*48))
        self.db.commit()
        self.db.close()
        self.db=sqlite3.connect(self.path)
        self.assertEqual(self.db.execute("SELECT wrapped FROM reflect_recovery_records").fetchone()[0],"ab"*48)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO reflect_recovery_records VALUES (?,?,?,?)",("v",2,"01"*12,"plaintext"))
    def test_no_plaintext_columns(self):
        self.assertEqual([x[1] for x in self.db.execute("PRAGMA table_info(reflect_envelopes)")],["vault_id","entry_id","revision","deleted","key_version","iv","ciphertext"])
        self.assertEqual([x[1] for x in self.db.execute("PRAGMA table_info(reflect_recovery_records)")],["vault_id","key_version","iv","wrapped"])
if __name__=="__main__":
    unittest.main()
