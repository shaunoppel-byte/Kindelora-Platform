import importlib
import unittest
qa=importlib.import_module("qa-batch04")
ROW={"title":"The River Bank","source":"https://librivox.org/the-wind-in-the-willows-by-kenneth-grahame-3/","download":"https://archive.org/download/wind_willows_1306_librivox/wind-willows_01_grahame.mp3"}
def page(links):
    return ("<html>Cori Samuel reads Kenneth Grahame in a whisper"+links+"</html>").encode()
def link(url):
    return '<a href="'+url+'">The River Bank</a>'
class Batch04Tests(unittest.TestCase):
    def test_exact_publisher_link(self):
        self.assertEqual(qa.exact_link(page(link(ROW["download"])),ROW),ROW["download"])
    def test_duplicate_links_rejected(self):
        with self.assertRaises(ValueError): qa.exact_link(page(link(ROW["download"])*2),ROW)
    def test_other_chapter_rejected(self):
        with self.assertRaises(ValueError): qa.exact_link(page(link(ROW["download"].replace("_01_","_02_"))),ROW)
    def test_wrong_edition_rejected(self):
        with self.assertRaises(ValueError): qa.exact_link(link(ROW["download"]).encode(),ROW)
    def test_untrusted_hosts_rejected(self):
        for url in ("http://archive.org/a.mp3","https://archive.org.example.org/a.mp3","https://user@archive.org/a.mp3"):
            self.assertFalse(qa.valid_url(url))
if __name__=="__main__": unittest.main()
