import unittest
from mir_compare import compare

class TestMIR(unittest.TestCase):
    def setUp(self):
        self.h=dict(event_id="synthetic-1", source="human", recorded_at="2026-01-01T10:00:00Z", selection="away")
        self.m=dict(event_id="synthetic-1", source="qiso", recorded_at="2026-01-01T10:05:00Z", selection="home", probabilities=dict(home=.7,away=.3,draw=0))
        self.r=dict(event_id="synthetic-1", start_utc="2026-01-01T11:00:00Z", verified_at="2026-01-01T14:00:00Z", status="final", outcome_source="synthetic-test", winner="away")
    def test_comparison(self):
        v=compare(self.h,self.m,self.r)
        self.assertTrue(v["human_correct"])
        self.assertFalse(v["qiso_correct"])
        self.assertIsNone(v["human_brier"])
        self.assertAlmostEqual(v["qiso_brier"],.98)
    def test_late(self):
        self.h["recorded_at"]=self.r["start_utc"]
        with self.assertRaises(ValueError): compare(self.h,self.m,self.r)
    def test_unsettled(self):
        self.r["status"]="pending"
        with self.assertRaises(ValueError): compare(self.h,self.m,self.r)
    def test_mismatch(self):
        self.m["event_id"]="other"
        with self.assertRaises(ValueError): compare(self.h,self.m,self.r)
    def test_bad_probability(self):
        self.m["probabilities"]["home"]=.9
        with self.assertRaises(ValueError): compare(self.h,self.m,self.r)
if __name__=="__main__": unittest.main()
