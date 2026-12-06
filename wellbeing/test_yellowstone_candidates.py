import importlib
import unittest
qa=importlib.import_module("qa-yellowstone-candidates")
PAGE="https://www.nps.gov/yell/learn/photosmultimedia/sounds-soundscapes.htm"
ROW={"title":"Soundscape - Lake","description":"Quiet night on the lake"}
def section(desc,url):
    return '<section><h3>Soundscape - Lake</h3><p>'+desc+'</p><audio src="'+url+'"></audio></section>'
class YellowstoneTests(unittest.TestCase):
    def test_exact_description_disambiguates_repeated_title(self):
        html=section("Birds on lake","/birds.mp3")+section(ROW["description"],"/night.mp3")
        self.assertEqual(qa.select_exact(html,ROW,PAGE),"https://www.nps.gov/night.mp3")
    def test_duplicate_matching_items_refused(self):
        with self.assertRaises(ValueError): qa.select_exact(section(ROW["description"],"/night.mp3")*2,ROW,PAGE)
    def test_wrong_description_refused(self):
        with self.assertRaises(ValueError): qa.select_exact(section("Different recording","/night.mp3"),ROW,PAGE)
    def test_untrusted_media_host_refused(self):
        with self.assertRaises(ValueError): qa.select_exact(section(ROW["description"],"https://other.example/night.mp3"),ROW,PAGE)
    def test_multiple_audio_in_same_item_refused(self):
        html=section(ROW["description"],"/night.mp3").replace("</section>",'<audio src="/other.mp3"></audio></section>')
        with self.assertRaises(ValueError): qa.select_exact(html,ROW,PAGE)
if __name__=="__main__": unittest.main()
