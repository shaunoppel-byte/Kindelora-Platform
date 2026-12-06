import importlib
import unittest
from unittest.mock import patch
import urllib.error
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
    def test_exact_extended_heading_markup(self):
        for html in (fixture().replace(b"h1>",b"h4>"),fixture().replace(b"<h1>",b'<div role="heading">').replace(b"</h1>",b"</div>"),fixture().replace(b"</h1>",b" by HoliznaCC0</h1>")):
            self.assertEqual(qa.select_download(html,ROW,PAGE),URL)
    def test_heading_still_required(self):
        with self.assertRaisesRegex(ValueError,"Exact track heading"):
            qa.select_download(fixture().replace(b"<h1>",b"<p>").replace(b"</h1>",b"</p>"),ROW,PAGE)
    def test_alternate_public_route(self):
        alternate=PAGE.replace("/music/","/index.php/music/",1)
        row={**ROW,"source":PAGE}
        with patch.object(qa,"fetch",side_effect=[(b"<html>Unrecognized layout</html>",PAGE,"text/html"),(fixture(),alternate,"text/html; charset=utf-8")]) as fetch:
            self.assertEqual(qa.discover_download(row),URL)
            self.assertEqual([c.args[0] for c in fetch.call_args_list],[PAGE,alternate])
    def test_no_retry_for_access_denial(self):
        with patch.object(qa,"fetch",side_effect=urllib.error.HTTPError(PAGE,403,"Forbidden",{},None)) as fetch:
            with self.assertRaises(urllib.error.HTTPError): qa.discover_download({**ROW,"source":PAGE})
            self.assertEqual(fetch.call_count,1)
    def test_wrong_track_redirect_rejected(self):
        with patch.object(qa,"fetch",return_value=(fixture(),PAGE.replace("meditation-1/","meditation-2/"),"text/html")) as fetch:
            with self.assertRaisesRegex(ValueError,"different track"): qa.discover_download({**ROW,"source":PAGE})
            self.assertEqual(fetch.call_count,1)
    def test_non_html_page_rejected(self):
        with patch.object(qa,"fetch",return_value=(fixture(),PAGE,"audio/mpeg")) as fetch:
            with self.assertRaisesRegex(ValueError,"not HTML"): qa.discover_download({**ROW,"source":PAGE})
            self.assertEqual(fetch.call_count,1)
    def test_both_routes_blocked(self):
        alternate=PAGE.replace("/music/","/index.php/music/",1)
        with patch.object(qa,"fetch",side_effect=[(fixture(licence="CC BY-NC 4.0"),PAGE,"text/html"),(fixture(label="Play"),alternate,"text/html")]):
            with self.assertRaisesRegex(ValueError,"Both public track routes blocked"): qa.discover_download({**ROW,"source":PAGE})
if __name__=="__main__": unittest.main()
