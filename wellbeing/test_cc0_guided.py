import importlib
import json
import unittest
qa=importlib.import_module("qa-cc0-guided")
ROW=json.loads((qa.ROOT/"cc0-guided-candidates.json").read_text())["candidate"]
def fixture():
    return {"metadata":{"identifier":ROW["identifier"],"title":ROW["title"],"creator":ROW["creator"],"mediatype":"audio","licenseurl":"http://creativecommons.org/publicdomain/zero/1.0/"},"files":[{"name":ROW["filename"],"source":"original","sha1":"a"*40,"size":"1234"}]}
class CC0SourceTests(unittest.TestCase):
    def test_exact_identity_and_checksum(self):
        f,n=qa.verify_item(fixture(),ROW)
        self.assertEqual(n,1234)
        self.assertEqual(f["sha1"],"a"*40)
    def test_wrong_item_license_and_creator_rejected(self):
        for key,value in (("identifier","other"),("creator","Other"),("licenseurl","https://creativecommons.org/licenses/by-nc/4.0/"),("access-restricted-item","true")):
            p=fixture();p["metadata"][key]=value
            with self.assertRaises(ValueError): qa.verify_item(p,ROW)
    def test_wrong_or_ambiguous_file_rejected(self):
        p=fixture();p["files"].append(dict(p["files"][0]))
        with self.assertRaises(ValueError): qa.verify_item(p,ROW)
        p=fixture();p["files"][0]["name"]="another.mp3"
        with self.assertRaises(ValueError): qa.verify_item(p,ROW)
    def test_private_or_unbounded_file_rejected(self):
        for key,val in (("private","true"),("size","999999999"),("sha1","invalid")):
            p=fixture();p["files"][0][key]=val
            with self.assertRaises(ValueError): qa.verify_item(p,ROW)
    def test_publisher_page_requires_cc0(self):
        page=(ROW["title"]+" by "+ROW["creator"]+" Usage CC0 1.0 Universal Uploaded by "+ROW["publisher"]).encode()
        qa.verify_publisher_page(page,ROW)
        with self.assertRaises(ValueError): qa.verify_publisher_page(page.replace(b"CC0 1.0 Universal",b"NonCommercial"),ROW)
if __name__=="__main__": unittest.main()
