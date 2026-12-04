import importlib
import io
import sys
import types
import unittest
from unittest.mock import patch

mod=importlib.import_module("upload-approved-six")
class FakeError(Exception):
    def __init__(self,status):
        self.response={"ResponseMetadata":{"HTTPStatusCode":status}}
class FakeClient:
    def __init__(self):
        self.objects={}
        self.puts=[]
    def get_object(self,Bucket,Key):
        if Key not in self.objects: raise FakeError(404)
        raw,ctype,meta=self.objects[Key]
        return {"Body":io.BytesIO(raw),"ContentType":ctype,"Metadata":meta}
    def put_object(self,**kw):
        assert kw["IfNoneMatch"]=="*"
        key=kw["Key"]
        if key in self.objects: raise FakeError(412)
        self.puts.append(key)
        self.objects[key]=(kw["Body"],kw["ContentType"],kw["Metadata"])
class UploadTest(unittest.TestCase):
    def setUp(self):
        self.fake=FakeClient()
        self.items=[("approved/audio/test.mp3",b"fixture","audio/mpeg",{"approved":"true","commercialrightsverified":"true"}),("approved/catalogue.json",b"{}","application/json",{})]
        self.modules=patch.dict(sys.modules,{"botocore":types.ModuleType("botocore"),"botocore.exceptions":types.SimpleNamespace(ClientError=FakeError)})
        self.modules.start()
        self.addCleanup(self.modules.stop)
    def test_create_only_then_idempotent(self):
        mod.upload(self.fake,"preview-fixture",self.items)
        self.assertEqual(self.fake.puts,[x[0] for x in self.items])
        mod.upload(self.fake,"preview-fixture",self.items)
        self.assertEqual(len(self.fake.puts),2)
    def test_existing_mismatch_stops_before_writes(self):
        self.fake.objects[self.items[1][0]]=(b"unexpected","application/json",{})
        with self.assertRaises(ValueError): mod.upload(self.fake,"preview-fixture",self.items)
        self.assertFalse(self.fake.puts)
    def test_partial_catalogue_stops(self):
        self.fake.objects[self.items[1][0]]=self.items[1][1:]
        with self.assertRaises(ValueError): mod.upload(self.fake,"preview-fixture",self.items)
        self.assertFalse(self.fake.puts)
    def test_missing_rights_metadata_stops(self):
        self.fake.objects[self.items[0][0]]=(b"fixture","audio/mpeg",{})
        with self.assertRaises(ValueError): mod.upload(self.fake,"preview-fixture",self.items)
        self.assertFalse(self.fake.puts)
if __name__=="__main__": unittest.main()
