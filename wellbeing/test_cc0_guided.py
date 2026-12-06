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
    def test_mp3_with_or_without_attached_cover(self):
        audio={"codec_type":"audio","codec_name":"mp3"}
        for streams,n in (([audio],0),([audio,{"codec_type":"video","codec_name":"mjpeg","disposition":{"attached_pic":1}}],1),([{"codec_type":"video","codec_name":"png","disposition":{"attached_pic":1}},audio],1)):
            self.assertEqual(qa.validate_media({"format":{"duration":"320.5"},"streams":streams}),(320.5,n))
    def test_unexpected_streams_remain_rejected(self):
        audio={"codec_type":"audio","codec_name":"mp3"}
        for streams in ([],[audio,audio],[audio,{"codec_type":"video","codec_name":"mjpeg","disposition":{"attached_pic":0}}],[audio,{"codec_type":"video","codec_name":"h264","disposition":{"attached_pic":1}}],[{"codec_type":"audio","codec_name":"aac"}],[audio,{"codec_type":"subtitle","codec_name":"subrip"}]):
            with self.assertRaises(ValueError): qa.validate_media({"format":{"duration":"320.5"},"streams":streams})
    def test_invalid_duration_remains_rejected(self):
        for d in ("nan","inf","119","3601",None,"N/A"):
            with self.assertRaises(ValueError): qa.validate_media({"format":{"duration":d},"streams":[{"codec_type":"audio","codec_name":"mp3"}]})
if __name__=="__main__": unittest.main()
