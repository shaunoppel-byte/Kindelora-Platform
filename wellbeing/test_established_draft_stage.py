import hashlib
import importlib
import pathlib
import tempfile
import unittest
stage=importlib.import_module("stage-established-drafts")
def pins(root):
    result=[]
    for name in ("forest-creek","amazon-toucans"):
        raw=name.encode()
        (root/(name+".mp3")).write_bytes(raw)
        result.append({"candidate":name,"approved":False,"deploymentVerified":False,"fullDecodeVerified":True,"mp3Sha256":hashlib.sha256(raw).hexdigest(),"mp3Bytes":len(raw)})
    return result
class DraftTests(unittest.TestCase):
    def test_exact_candidates_only(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            items=stage.candidates(root,pins(root))
            self.assertEqual(len(items),2)
            self.assertTrue(all(k.startswith(stage.PREFIX) and k.endswith(hashlib.sha256(v).hexdigest()+".mp3") for k,v in items))
    def test_corrupt_file_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d); p=pins(root)
            (root/"forest-creek.mp3").write_bytes(b"X"*p[0]["mp3Bytes"])
            with self.assertRaises(ValueError): stage.candidates(root,p)
    def test_approval_state_and_duplicate_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d); p=pins(root)
            with self.assertRaises(ValueError): stage.candidates(root,[p[0],p[0]])
            p[0]["approved"]=True
            with self.assertRaises(ValueError): stage.candidates(root,p)
if __name__=="__main__": unittest.main()
