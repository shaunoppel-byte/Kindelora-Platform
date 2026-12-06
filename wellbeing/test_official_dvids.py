import importlib
import json
import unittest
qa=importlib.import_module("qa-official-dvids")
ROW=json.loads((qa.ROOT/"official-dvids-candidates.json").read_text())["recordings"][0]
URL="https://media.dvidshub.net/2206/"+ROW["filename"]
def listing(url=qa.FEED):
    return {"results":[{"collectionId":1630223112,"collectionName":"Military Meditation Coach","artistName":"Defense Health Agency","feedUrl":url}]}
def item(title=ROW["title"],url=URL,link=ROW["source"]):
    return '<item><title>'+title+'</title><link>'+link+'</link><enclosure type="audio/mpeg" url="'+url+'"/></item>'
def feed(items):
    return ('<rss><channel><title>Military Meditation Coach</title><link>'+qa.SERIES+'</link>'+items+'</channel></rss>').encode()
class OfficialSourceTests(unittest.TestCase):
    def test_exact_directory_and_episode(self):
        self.assertEqual(qa.feed_url(listing()),qa.FEED)
        self.assertEqual(qa.choose(feed(item("Ep 12 Military Meditation Coach - "+ROW["title"])),ROW),URL)
    def test_directory_mismatch(self):
        for url in ("https://example.org/rss/podcast/530","https://www.dvidshub.net/rss/podcast/531","http://www.dvidshub.net/rss/podcast/530"):
            with self.assertRaises(ValueError): qa.feed_url(listing(url))
    def test_wrong_title_or_source(self):
        for xml in (feed(item("Another meditation")),feed(item(link=qa.SERIES)),feed(item()*2)):
            with self.assertRaises(ValueError): qa.choose(xml,ROW)
    def test_repeated_title_needs_exact_individual_link(self):
        self.assertEqual(qa.choose(feed(item()+item(link=qa.SERIES)),ROW),URL)
    def test_wrong_filename_and_untrusted_host(self):
        for url in (URL.replace(ROW["filename"],"other.mp3"),URL.replace("media.dvidshub.net","media.dvidshub.net.example.org")):
            with self.assertRaises(ValueError): qa.choose(feed(item(url=url)),ROW)
    def test_no_external_xml(self):
        with self.assertRaises(ValueError): qa.choose(b"<!DOCTYPE rss>"+feed(item()),ROW)
    def test_channel_marketing_link_not_used_as_episode_identity(self):
        xml=feed(item()).replace(qa.SERIES.encode(),b"http://www.dvidshub.net/")
        self.assertEqual(qa.choose(xml,ROW),URL)
        with self.assertRaises(ValueError): qa.choose(xml,ROW,verified_feed_url="https://www.dvidshub.net/rss/podcast/531")
    def test_episode_numeric_identity_accepts_legacy_metadata_alias(self):
        expected=qa.episode_identity(ROW["source"])
        self.assertEqual(qa.choose(feed(item(link="http://dvidshub.net/audio/"+expected)),ROW),URL)
        for link in ("https://www.dvidshub.net/audio/999999", "https://dvidshub.net.example.org/audio/"+expected, "https://www.dvidshub.net/podcast/"+expected, "https://user@dvidshub.net/audio/"+expected):
            with self.assertRaises(ValueError): qa.choose(feed(item(link=link)),ROW)
    def test_exact_feed_identity_rejects_other_redirect_targets(self):
        for url in ("https://www.dvidshub.net/rss/podcast/531","https://www.dvidshub.net/rss/podcast/530?other=1","https://itunes.apple.com/rss/podcast/530","http://www.dvidshub.net/rss/podcast/530"):
            self.assertFalse(qa.feed_identity(url))
        self.assertTrue(qa.feed_identity("https://dvidshub.net/rss/podcast/530/"))
    def test_exact_title_and_id_are_both_required(self):
        expected=qa.episode_identity(ROW["source"])
        with self.assertRaises(ValueError): qa.choose(feed(item(title="Different meditation",link="https://dvidshub.net/audio/"+expected)),ROW)
if __name__=="__main__": unittest.main()
