import unittest
from backend.service import validate, advise


class SalesAdvice(unittest.TestCase):
    def setUp(self):
        self.ctx = dict(role=1, industry=2, priority=0, condition="review")

    def test_no_free_text(self):
        for delta in ({"notes": "test"}, {"role": True}, {"industry": -1},
                      {"condition": "unknown"}, {"priority": 3}, {"role": "0"}):
            with self.assertRaises(ValueError):
                validate(dict(self.ctx, **delta))

    def test_authority(self):
        for cond, word in (("noData", "虚构"), ("stop", "停止"), ("budget", "暂停")):
            ctx = dict(self.ctx, condition=cond)
            out = advise(ctx,validate(ctx))
            self.assertIn(word, out["hint"])
            self.assertEqual(out["source"], "固定边界")
