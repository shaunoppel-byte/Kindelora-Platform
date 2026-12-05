import hashlib
import io
import json
import unittest
from additive_catalogue_transport import CATALOGUE, read_snapshot, publish_catalogue, restore_catalogue, sha
BUCKET="kindelora-wellbeing-preview"
def raw(x): return json.dumps(x,separators=(",",":")).encode()
def row(id): return {"id":id,"title":id,"duration":120,"approved":True}
class Fake:
    def __init__(self): self.objects={}; self.writes=[]
    def seed(self,key,body,ctype,metadata=None):
        self.objects[key]=(body,ctype,metadata or {},'"'+hashlib.md5(body).hexdigest()+'"')
    def get_object(self,Bucket,Key):
        body,ctype,metadata,etag=self.objects[Key]
        return {"Body":io.BytesIO(body),"ContentType":ctype,"Metadata":metadata,"ETag":etag}
    def put_object(self,**kwargs):
        key=kwargs["Key"]
        if kwargs["IfMatch"]!=self.objects[key][3]: raise ValueError("412")
        self.writes.append(kwargs)
        self.seed(key,kwargs["Body"],kwargs["ContentType"],kwargs["Metadata"])
        return {"ETag":self.objects[key][3]}
class TransportTests(unittest.TestCase):
    def setUp(self):
        self.c=Fake()
        self.before=raw({"approved":True,"sessions":[row("breathe-01")]})
        self.after=raw({"approved":True,"sessions":[row("breathe-01"),row("soundscapes-02")]})
        self.c.seed(CATALOGUE,self.before,"application/json")
        self.base=read_snapshot(self.c,BUCKET,CATALOGUE)
        self.audio="approved/audio/soundscapes-02.mp3"
        self.detail="approved/sessions/soundscapes-02.json"
        self.c.seed(self.audio,b"fixture","audio/mpeg",{"approved":"true","commercialrightsverified":"true"})
        self.c.seed(self.detail,raw(row("soundscapes-02")),"application/json")
        self.expected={k:sha(self.c.objects[k][0]) for k in (self.audio,self.detail)}
    def publish(self):
        return publish_catalogue(self.c,BUCKET,self.base,self.after,self.expected,sha(self.before),sha(self.after))
    def test_publish_and_conditional_restore(self):
        result=self.publish()
        self.assertEqual(result.raw,self.after)
        self.assertEqual(self.c.writes[0]["IfMatch"],self.base.etag)
        self.assertEqual(restore_catalogue(self.c,BUCKET,self.base,result).raw,self.before)
        self.assertEqual(self.c.writes[1]["IfMatch"],result.etag)
    def test_concurrent_change_blocks_write(self):
        self.c.seed(CATALOGUE,b'changed',"application/json")
        with self.assertRaises(ValueError): self.publish()
        self.assertEqual(self.c.writes,[])
    def test_bad_staged_checksum_blocks_write(self):
        self.expected[self.audio]="bad"
        with self.assertRaises(ValueError): self.publish()
        self.assertEqual(self.c.writes,[])
    def test_existing_entry_replacement_blocks_write(self):
        self.after=raw({"approved":True,"sessions":[row("sleep-01"),row("soundscapes-02")]})
        with self.assertRaises(ValueError): self.publish()
        self.assertEqual(self.c.writes,[])
    def test_rollback_refuses_unrelated_change(self):
        result=self.publish()
        self.c.seed(CATALOGUE,b'other',"application/json")
        with self.assertRaises(ValueError): restore_catalogue(self.c,BUCKET,self.base,result)
        self.assertEqual(len(self.c.writes),1)
    def test_atomic_condition_rejects_race(self):
        put=self.c.put_object
        def race(**kwargs):
            self.c.seed(CATALOGUE,b'concurrent',"application/json")
            return put(**kwargs)
        self.c.put_object=race
        with self.assertRaises(ValueError): self.publish()
        self.assertEqual(self.c.writes,[])
if __name__=="__main__": unittest.main()
