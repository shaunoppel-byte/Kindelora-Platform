import importlib
import unittest

reader = importlib.import_module("read-exact-private-drafts")

class ReadOnlyReleaseFlagTests(unittest.TestCase):
    def test_existing_active_and_inactive_states_allowed(self):
        for flag in (None, {"type":"plain_text","value":"true"}, {"type":"plain_text","value":"false"}):
            self.assertTrue(reader.valid_read_only_release_flag(flag))
    def test_unexpected_or_secret_representation_rejected(self):
        for flag in (True, "true", {}, {"type":"secret_text","value":"true"}, {"type":"plain_text","value":"yes"}, {"type":"plain_text","value":True}):
            self.assertFalse(reader.valid_read_only_release_flag(flag))

if __name__ == "__main__":
    unittest.main()
