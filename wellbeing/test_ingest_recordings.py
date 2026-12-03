import importlib.util, pathlib, tempfile, unittest, hashlib,json
spec=importlib.util.spec_from_file_location("ingest",pathlib.Path(__file__).with_name("ingest-recordings.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class IngestTests(unittest.TestCase):
    def test_story_variants(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=pathlib.Path(tmp); entries=[]
            for i,rate in enumerate((64,128)):
                data=bytes([rate]); name=f"story-{i}.mp3";(p/name).write_bytes(data)
                entries.append(dict(id=f"story-{i}",download=f"https://archive.org/a_{rate}kb.mp3",sha256=hashlib.sha256(data).hexdigest(),durationSeconds=180))
            (p/"register.json").write_text(json.dumps(entries))
            m.ingest(p,p/"out","sleep")
            result=json.loads((p/"out/release.json").read_text())
            self.assertEqual(len(result),1)
            self.assertEqual((p/"out/sleep-01.mp3").read_bytes(),bytes([128]))
            self.assertFalse(result[0]["approved"])
    def test_unprepared_nature(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=pathlib.Path(tmp);(p/"register.json").write_text(json.dumps([dict(id="rain",sha256="x",durationSeconds=180)]))
            with self.assertRaises(ValueError): m.ingest(p,p/"out","soundscapes")
            self.assertFalse((p/"out").exists())
if __name__=="__main__": unittest.main()
