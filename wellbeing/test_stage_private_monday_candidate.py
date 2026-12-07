import importlib, unittest
from unittest.mock import patch
m=importlib.import_module("stage-private-monday-candidate")
class CandidateTests(unittest.TestCase):
    def test_exact_pins_and_playback(self):
        source=b"synthetic";audio=b"synthetic audio";digest=m.sha(audio)
        e={"edition":m.EDITION,"sourceSHA256":m.sha(source),"audioSHA256":digest,"bytes":len(audio),"model":m.MODEL,"voice":"af_heart","speed":0.75,"fullDecodeVerified":True,"published":False}
        p={"sourceSHA256":m.sha(source),"audioSHA256":digest,"productionVerified":False,"installedAppVerified":False,"results":[{"viewport":v,"nativeBrowserPlayback":True,"threeSeekChecks":True,"pauseVerified":True} for v in ({"width":1280,"height":800},{"width":390,"height":844})]}
        with patch.object(m,"SOURCE",m.sha(source)):
            self.assertEqual(m.validate(source,audio,e,p),"drafts/monday/"+m.EDITION+"/"+digest+".mp3")
            for bad in (dict(e,voice="other"),dict(e,published=True),dict(e,audioSHA256="bad")):
                with self.assertRaises(ValueError): m.validate(source,audio,bad,p)
            with self.assertRaises(ValueError): m.validate(b"changed",audio,e,p)
            with self.assertRaises(ValueError): m.validate(source,audio,e,dict(p,results=p["results"][:1]))
    def test_no_public_key(self):
        with self.assertRaises(ValueError): m.stage(None,"editions/"+m.EDITION+".mp3",b"data")
if __name__=="__main__": unittest.main()
