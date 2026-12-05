import hashlib
import importlib.util
import io
import pathlib
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("source_qa", pathlib.Path(__file__).with_name("qa-established-candidates.py"))
qa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qa)

DATA = b"fixture audio bytes"
def entry(**overrides):
    return {"candidate":"fixture","approved":False,"sourceSha1":hashlib.sha1(DATA).hexdigest(),
            "sourceBytes":len(DATA),"duration":120,"license":"CC0-1.0",
            "download":"https://upload.wikimedia.org/example.ogg",**overrides}

class Response(io.BytesIO):
    def geturl(self):
        return "https://upload.wikimedia.org/example.ogg"

class SourceIntegrityTests(unittest.TestCase):
    def test_exact_pinned_bytes_accepted(self):
        with tempfile.TemporaryDirectory() as root:
            target=pathlib.Path(root)/"test.ogg"
            with patch.object(qa.urllib.request,"urlopen",return_value=Response(DATA)):
                qa.download(entry(),target)
            self.assertEqual(target.read_bytes(),DATA)
    def test_truncated_oversized_and_corrupt_downloads_rejected(self):
        for data in (DATA[:-1],DATA+b"x",b"x"*len(DATA)):
            with self.subTest(data=data), tempfile.TemporaryDirectory() as root:
                with patch.object(qa.urllib.request,"urlopen",return_value=Response(data)):
                    with self.assertRaises(ValueError):
                        qa.download(entry(),pathlib.Path(root)/"test.ogg")
    def test_invalid_pins_and_approval_rejected_before_network(self):
        for invalid in ({"candidate":"../escape"},{"approved":True},{"sourceSha1":"wrong"},
                        {"sourceBytes":0},{"sourceBytes":101*1024*1024},{"duration":float("nan")},
                        {"duration":3601},{"license":"CC-BY-NC"}):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                qa.validate_entry(entry(**invalid))
    def test_untrusted_host_rejected_without_fetch(self):
        with patch.object(qa.urllib.request,"urlopen") as request:
            with self.assertRaises(ValueError):
                qa.download(entry(download="https://example.com/audio.ogg"),pathlib.Path("unused"))
            request.assert_not_called()
    def test_untrusted_redirect_rejected(self):
        class Redirect(Response):
            def geturl(self):
                return "https://example.com/audio.ogg"
        with tempfile.TemporaryDirectory() as root:
            with patch.object(qa.urllib.request,"urlopen",return_value=Redirect(DATA)):
                with self.assertRaises(ValueError):
                    qa.download(entry(),pathlib.Path(root)/"test.ogg")

if __name__=="__main__":
    unittest.main()
