import importlib
import unittest
qa=importlib.import_module("qa-nps-candidates")
PAGE="https://www.nps.gov/subjects/sound/sounds-rain.htm"
class SelectionTests(unittest.TestCase):
    def test_exact_title_and_local_audio(self):
        html=b'<main><article><h3>Rain</h3><audio><source src="/rain.mp3"></audio></article><article><h3>Stream</h3><audio src="/stream.mp3"></audio></article></main>'
        self.assertEqual(qa.select_audio(html,"Rain",PAGE),"https://www.nps.gov/rain.mp3")
    def test_wrong_item_and_external_host(self):
        for html in (b'<article><h3>Rain</h3><audio src="https://example.com/rain.mp3"></audio></article>', b'<article><h3>Rain</h3><h3>Stream</h3><audio src="/stream.mp3"></audio></article>'):
            with self.assertRaises(ValueError): qa.select_audio(html,"Rain",PAGE)
    def test_duplicate_title_or_audio(self):
        for html in (b'<article><h3>Rain</h3><h3>Rain</h3><audio src="/rain.mp3"></audio></article>',b'<article><h3>Rain</h3><audio src="/rain.mp3"></audio><audio src="/other.mp3"></audio></article>'):
            with self.assertRaises(ValueError): qa.select_audio(html,"Rain",PAGE)
    def test_url_boundaries(self):
        for url in ("http://www.nps.gov/rain.mp3","https://www.nps.gov.example.com/rain.mp3","https://user@www.nps.gov/rain.mp3"):
            self.assertFalse(qa.valid_url(url))
if __name__=="__main__": unittest.main()
