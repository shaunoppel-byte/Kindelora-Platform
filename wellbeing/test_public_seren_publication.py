import importlib, unittest
from unittest.mock import patch
from additive_catalogue_transport import Snapshot
m=importlib.import_module("publish-public-seren-sample")
class Contract(unittest.TestCase):
    def test_exact_source(self):
        raw=b"fixture"
        import hashlib
        good=Snapshot(raw,'"etag"',"audio/mpeg",{"approved":"true","commercialrightsverified":"true"})
        with patch.object(m,"DIGEST",hashlib.sha256(raw).hexdigest()):
            m.check_source(good)
            with self.assertRaises(ValueError): m.check_source(Snapshot(raw,'"etag"',"audio/mpeg",{}))
            with self.assertRaises(ValueError): m.check_source(Snapshot(b"other",'"etag"',"audio/mpeg",good.metadata))
    def test_copy_metadata_and_exact_bytes(self):
        m.verify_copy(Snapshot(b"x",'"etag"',"audio/mpeg",m.META),b"x")
        for obj in [Snapshot(b"x",'"etag"',"audio/mpeg",{}),Snapshot(b"y",'"etag"',"audio/mpeg",m.META)]:
            with self.assertRaises(ValueError): m.verify_copy(obj,b"x")
    def test_distinct_paths(self):
        self.assertEqual(m.SOURCE,"approved/audio/daily-calm-01.mp3")
        self.assertEqual(m.TARGET,"public-samples/one-kind-moment-v1.mp3")
        self.assertNotEqual(m.SOURCE,m.TARGET)

    def test_inspection_returns_before_publication(self):
        import inspect
        src=inspect.getsource(m.main)
        self.assertIn('if inspect:',src)
        self.assertLess(src.index('if inspect:'),src.index('publish(client,source)'))
        self.assertIn('return',src[src.index('if inspect:'):src.index('publish(client,source)')])

    def test_public_read_only_probe(self):
        import inspect
        src=inspect.getsource(m.main)
        branch=src[src.index('if inspect:'):src.index('publish(client,source)')]
        self.assertIn('verify_public(opener,source)',branch)
        self.assertNotIn('put_object',branch)
        self.assertIn('return',branch)
