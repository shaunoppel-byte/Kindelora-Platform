import importlib, unittest
from unittest.mock import patch, Mock
from botocore.exceptions import ClientError
m=importlib.import_module("publish-retained-monday-narration")
class ReleaseTests(unittest.TestCase):
    def test_exact_pins(self):
        source=b"source";audio=b"a"*1546029
        with patch.object(m,"SOURCE",m.draft.sha(source)),patch.object(m,"AUDIO",m.draft.sha(audio)):
            meta={"candidate":"true","published":"false","sourcesha256":m.SOURCE,"sha256":m.AUDIO}
            self.assertEqual(m.validate(source,(audio,"audio/mpeg",meta)),audio)
            with self.assertRaises(ValueError): m.validate(b"changed",(audio,"audio/mpeg",meta))
            with self.assertRaises(ValueError): m.validate(source,(audio,"audio/mpeg",dict(meta,published="true")))
            with self.assertRaises(ValueError): m.validate(source,(b"x"*1546029,"audio/mpeg",meta))
    def test_existing_target_never_overwritten(self):
        client=Mock()
        with patch.object(m.draft,"read",return_value=(b"text","application/json",{})),patch.object(m,"validate",return_value=b"audio"):
            with self.assertRaises(ValueError): m.release(client,Mock())
        client.put_object.assert_not_called()
    def test_conditional_create_and_rollback(self):
        client=Mock()
        missing=ClientError({"ResponseMetadata":{"HTTPStatusCode":404}},"HeadObject")
        tag='"'+"a"*32+'"'
        meta={"candidate":"false","published":"true","sourcesha256":m.SOURCE,"sha256":m.AUDIO}
        client.head_object.side_effect=[missing,{"ETag":tag,"Metadata":meta},missing]
        client.put_object.return_value={"ETag":tag}
        reads=[(b"text","application/json",{}),(b"audio","audio/mpeg",{}),(b"changed","audio/mpeg",{})]
        with patch.object(m.draft,"read",side_effect=reads),patch.object(m,"validate",return_value=b"audio"):
            with self.assertRaises(ValueError): m.release(client,Mock())
        self.assertEqual(client.put_object.call_args.kwargs["IfNoneMatch"],"*")
        client.delete_object.assert_called_once_with(Bucket=m.BUCKET,Key=m.TARGET,IfMatch=tag)
if __name__=="__main__": unittest.main()
