import importlib
import unittest
qa=importlib.import_module("qa-cc0-ambient-music")
ROW={"title":"20 Minute Meditation 1","creator":"HoliznaCC0"}
PAGE="https://freemusicarchive.org/music/holiznacc0/space-sleep-meditation/20-minute-meditation-1/"
URL="https://files.freemusicarchive.org/music/track.mp3"
def fixture(url=URL,licence="CC0 1.0 Universal License",label="Download"):
    return ('<h1>'+ROW["title"]+'</h1><p>'+ROW["title"]+' by '+ROW["creator"]+' is licensed under a '+licence+'</p><a href="'+url+'">'+label+'</a>').encode()
class AmbientSourceTests(unittest.TestCase):
    def test_exact_public_download(self):
        self.assertEqual(qa.select_download(fixture(),ROW,PAGE),URL)
    def test_noncommercial_licence_rejected(self):
        with self.assertRaises(ValueError): qa.select_download(fixture(licence="CC BY-NC 4.0"),ROW,PAGE)
    def test_preview_not_accepted(self):
        for html in (fixture(label="Play"),fixture(url=URL.replace("track","preview-track"))):
            with self.assertRaises(ValueError): qa.select_download(html,ROW,PAGE)
    def test_untrusted_or_login_link_rejected(self):
        for url in ("https://example.org/track.mp3","https://freemusicarchive.org/login","http://files.freemusicarchive.org/track.mp3"):
            with self.assertRaises(ValueError): qa.select_download(fixture(url=url),ROW,PAGE)
    def test_ambiguous_download_rejected(self):
        with self.assertRaises(ValueError): qa.select_download(fixture()+b'<a href="https://files.freemusicarchive.org/other.mp3">Download</a>',ROW,PAGE)
    def test_wrong_title_or_creator_rejected(self):
        for row in ({**ROW,"title":"20 Minute Meditation 2"},{**ROW,"creator":"Other"}):
            with self.assertRaises(ValueError): qa.select_download(fixture(),row,PAGE)
if __name__=="__main__": unittest.main()
