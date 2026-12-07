import importlib, unittest
from unittest.mock import patch
m=importlib.import_module("stage-private-monday-candidate")
class CandidateTests(unittest.TestCase):
    def test_exact_pins_and_playback(self):
        source=b"synthetic";audio=b"synthetic audio";digest=m.sha(audio)
        e={"edition":m.EDITION,"sourceSHA256":m.sha(source),"audioSHA256":digest,"bytes":len(audio),"model":m.MODEL,"voice":"af_heart","speed":0.75,"fullDecodeVerified":True,"published":False}
        p={"sourceSHA256":m.sha(source),"audioSHA256":digest,"productionVerified":False,"installedAppVerified":False,"results":[{"viewport":v,"nativeBrowserPlayback":True,"threeSeekChecks":True,"pauseVerified":True} for v in ({"width":1280,"height":800},{"width":390,"height":844})]}
        t={"sourceSHA256":m.sha(source),"audioSHA256":digest,"modelSHA256":"25a8566e1d0c1e2231d1c762132cd20e0f96a85d16145c3a00adf5d1ac670ead","referenceWords":100,"wordErrors":5,"passed":True,"automatedComparisonOnly":True}
        with patch.object(m,"SOURCE",m.sha(source)):
            self.assertEqual(m.validate(source,audio,e,p,t),"drafts/monday/"+m.EDITION+"/"+digest+".mp3")
            for bad in (dict(e,voice="other"),dict(e,published=True),dict(e,audioSHA256="bad")):
                with self.assertRaises(ValueError): m.validate(source,audio,bad,p,t)
            with self.assertRaises(ValueError): m.validate(b"changed",audio,e,p,t)
            with self.assertRaises(ValueError): m.validate(source,audio,e,dict(p,results=p["results"][:1]),t)
            with self.assertRaises(ValueError): m.validate(source,audio,e,p,dict(t,wordErrors=13))
            with self.assertRaises(ValueError): m.validate(source,audio,e,p,dict(t,audioSHA256="other"))
    def test_no_public_key(self):
        with self.assertRaises(ValueError): m.stage(None,"editions/"+m.EDITION+".mp3",b"data")
class TranscriptTests(unittest.TestCase):
    def test_comparison(self):
        asr=importlib.import_module("verify-private-monday-transcript")
        self.assertEqual(asr.tokens("It’s a lovely day!"),["its","a","lovely","day"])
        self.assertEqual(asr.distance(["one","two","three"],["one","four"]),2)
        reference=" ".join(["kindness"]*100)
        self.assertTrue(asr.compare(reference,reference)["passed"])
        self.assertFalse(asr.compare(reference," ".join(["kindness"]*80))["passed"])
        self.assertTrue(asr.compare(reference," ".join(["kindness"]*88))["passed"])
        self.assertFalse(asr.compare(reference," ".join(["kindness"]*87))["passed"])
if __name__=="__main__": unittest.main()
