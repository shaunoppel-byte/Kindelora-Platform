import importlib.util
import pathlib
import unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("generator",ROOT/"scripts/generate_monday_guest.py")
g=importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)
class GeneratorTests(unittest.TestCase):
    def setUp(self):
        self.page=(ROOT/"motivational-monday.html").read_text(encoding="utf-8")
        self.edition=dict(editorial_status="approved",reviewer="synthetic",approved_at="2027-01-01",date="2027-01-04",title="Synthetic <test>",deck="Test deck",quote="Original test quote",quote_attribution="original",art_label="Complimentary edition",paragraphs=["Synthetic & safe"])
    def test_candidate(self):
        out=g.render(self.page,self.edition)
        self.assertIn("Synthetic &lt;test&gt;",out)
        self.assertIn("Synthetic &amp; safe",out)
        anchor='<section class="section shell" id="weekly-message"'
        self.assertEqual(out.split(anchor)[1],self.page.split(anchor)[1])
        self.assertEqual(out.count('id="guest-monday-listen"'),1)
        self.assertIn("Complimentary · Device narration",out)
    def test_unapproved(self):
        self.edition["editorial_status"]="draft"
        with self.assertRaises(ValueError):g.render(self.page,self.edition)
    def test_non_monday(self):
        self.edition["date"]="2027-01-05"
        with self.assertRaises(ValueError):g.render(self.page,self.edition)
if __name__=="__main__":unittest.main()
