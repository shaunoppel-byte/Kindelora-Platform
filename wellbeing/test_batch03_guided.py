import importlib
import unittest
qa=importlib.import_module("qa-batch03-guided")
def feed(items,author="Defense Health Agency"):
    return ('<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Military Meditation Coach Podcast</title><itunes:author>'+author+'</itunes:author>'+items+'</channel></rss>').encode()
def item(title,url="https://feeds.soundcloud.com/example.mp3"):
    return '<item><title>'+title+'</title><enclosure type="audio/mpeg" url="'+url+'"/></item>'
class FeedTests(unittest.TestCase):
    def test_exact_episode(self):
        self.assertEqual(qa.choose_enclosure(feed(item("A Quick Body Scan")+item("Guided Body Scan")),"A Quick Body Scan"),"https://feeds.soundcloud.com/example.mp3")
    def test_duplicate_or_wrong_title(self):
        for value in (feed(item("Guided Body Scan")),feed(item("A Quick Body Scan")*2)):
            with self.assertRaises(ValueError): qa.choose_enclosure(value,"A Quick Body Scan")
    def test_wrong_publisher(self):
        with self.assertRaises(ValueError): qa.choose_enclosure(feed(item("A Quick Body Scan"),"Other"),"A Quick Body Scan")
    def test_untrusted_url(self):
        with self.assertRaises(ValueError): qa.choose_enclosure(feed(item("A Quick Body Scan","https://soundcloud.com.example.org/a.mp3")),"A Quick Body Scan")
    def test_external_xml_declarations_rejected(self):
        with self.assertRaises(ValueError): qa.choose_enclosure(b'<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+feed(item("A Quick Body Scan")),"A Quick Body Scan")
if __name__=="__main__": unittest.main()
