import importlib
import unittest
qa=importlib.import_module("qa-batch05")
def pin():
    return {"candidate":"river-bank","sourceSha256":"a"*64,"sourceBytes":123,"duration":2190.46775,"fullDecodeVerified":True,"silenceEvents":1,"approved":False,"commercialRightsVerified":False}
def home(url=qa.MEDIA):
    return ('<html>Steve Diamond<h3>Lovingkindness (Metta) Meditation</h3><audio src="'+url+'"></audio></html>').encode()
def terms(url=qa.LICENSE):
    return ('<html><a href="'+url+'">Attribution, No Derivatives</a></html>').encode()
class ExactSourceTests(unittest.TestCase):
    def test_exact_pins_pass(self):
        qa.verify_sleep_pin(pin(),pin())
    def test_changed_master_and_approval_rejected(self):
        for key,val in (("sourceBytes",124),("sourceSha256","b"*64),("duration",2191),("approved",True),("commercialRightsVerified",True)):
            with self.assertRaises(ValueError): qa.verify_sleep_pin({**pin(),key:val},pin())
    def test_exact_publisher_link_and_licence(self):
        qa.verify_guided_source(home(),terms())
    def test_wrong_link_or_licence_rejected(self):
        for p,t in ((home("https://example.org/metta.mp3"),terms()),(home(),terms("https://creativecommons.org/licenses/by-nc/3.0/"))):
            with self.assertRaises(ValueError): qa.verify_guided_source(p,t)
    def test_untrusted_or_insecure_urls(self):
        for url in ("http://morethanmindful.com/a","https://morethanmindful.com.example.org/a","https://x@morethanmindful.com/a","https://morethanmindful.com:8080/a"):
            self.assertFalse(qa.trusted_publisher(url))
if __name__=="__main__": unittest.main()
