import hashlib
import importlib
import io
import json
import sys
import types
import unittest
from unittest.mock import patch
from additive_catalogue_transport import CATALOGUE,read_snapshot
transfer=importlib.import_module("transfer-first-expansion-preview")
class ClientError(Exception):
    def __init__(self,status):
        self.response={"ResponseMetadata":{"HTTPStatusCode":status}}
class Fake:
    def __init__(self): self.objects={}; self.writes=[]
    def seed(self,key,raw,ctype,meta):
        self.objects[key]=(raw,ctype,meta,'"'+hashlib.md5(raw).hexdigest()+'"')
    def get_object(self,Bucket,Key):
        assert Bucket==transfer.PREVIEW
        if Key not in self.objects: raise ClientError(404)
        raw,ctype,meta,etag=self.objects[Key]
        return {"Body":io.BytesIO(raw),"ContentType":ctype,"Metadata":meta,"ETag":etag}
    def put_object(self,**kw):
        assert kw["Bucket"]==transfer.PREVIEW
        key=kw["Key"]
        if kw.get("IfNoneMatch")=="*" and key in self.objects: raise ClientError(412)
        if "IfMatch" in kw and kw["IfMatch"]!=self.objects[key][3]: raise ClientError(412)
        self.writes.append(kw)
        self.seed(key,kw["Body"],kw["ContentType"],kw["Metadata"])
        return {"ETag":self.objects[key][3]}
def row(sid): return {"id":sid,"title":sid,"duration":120,"approved":True}
def raw(obj): return json.dumps(obj,separators=(",",":")).encode()
class TransferTests(unittest.TestCase):
    def setUp(self):
        self.c=Fake()
        self.c.seed(CATALOGUE,raw({"approved":True,"sessions":[row("soundscapes-01")]}),"application/json",{})
        self.baseline=read_snapshot(self.c,transfer.PREVIEW,CATALOGUE)
        self.rows=[row("soundscapes-02")]
        self.audio="approved/audio/soundscapes-02.mp3"
        self.detail="approved/sessions/soundscapes-02.json"
        self.items={self.audio:(b"fixture","audio/mpeg",{"approved":"true","commercialrightsverified":"true"}),self.detail:(raw(self.rows[0]),"application/json",{})}
        module=types.ModuleType("botocore.exceptions");module.ClientError=ClientError
        self.patcher=patch.dict(sys.modules,{"botocore.exceptions":module});self.patcher.start();self.addCleanup(self.patcher.stop)
    def test_create_only_then_catalogue_last(self):
        result=transfer.stage(self.c,self.baseline,self.rows,self.items)
        self.assertEqual(len(json.loads(result.raw)["sessions"]),2)
        self.assertEqual([x["Key"] for x in self.c.writes],[self.audio,self.detail,CATALOGUE])
        self.assertTrue(all(x.get("IfNoneMatch")=="*" for x in self.c.writes[:-1]))
        self.assertEqual(self.c.writes[-1]["IfMatch"],self.baseline.etag)
    def test_conflicting_existing_object_blocks_every_write(self):
        self.c.seed(self.detail,b"different","application/json",{})
        with self.assertRaises(ValueError): transfer.stage(self.c,self.baseline,self.rows,self.items)
        self.assertEqual(self.c.writes,[])
    def test_identical_partial_transfer_resumes(self):
        self.c.seed(self.audio,*self.items[self.audio])
        transfer.stage(self.c,self.baseline,self.rows,self.items)
        self.assertEqual([x["Key"] for x in self.c.writes],[self.detail,CATALOGUE])
    def test_catalogue_collision_blocks_before_write(self):
        with self.assertRaises(ValueError): transfer.stage(self.c,self.baseline,[row("soundscapes-01")],self.items)
        self.assertEqual(self.c.writes,[])
    def test_stale_baseline_blocks_writes(self):
        self.c.seed(CATALOGUE,raw({"approved":True,"sessions":[row("soundscapes-01"),row("sleep-01")]}),"application/json",{})
        with self.assertRaises(ValueError): transfer.stage(self.c,self.baseline,self.rows,self.items)
        self.assertEqual(self.c.writes,[])
if __name__=="__main__": unittest.main()
