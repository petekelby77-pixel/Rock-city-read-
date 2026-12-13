import unittest
from intuition_hybrid import blend, brier

class HybridTest(unittest.TestCase):
    def setUp(self):
        self.start="2026-01-01T12:00:00Z"
        self.model=dict(event_id="test",source="qiso",recorded_at="2026-01-01T10:00:00Z",probabilities=dict(home=.7,away=.3,draw=0))
        self.human=dict(event_id="test",source="human",recorded_at="2026-01-01T11:00:00Z",probabilities=dict(home=.2,away=.8,draw=0))
    def test_blend(self):
        p=blend(self.model,self.human,self.start)
        self.assertAlmostEqual(p["home"],.65)
        self.assertAlmostEqual(p["away"],.35)
        self.assertAlmostEqual(sum(p.values()),1)
        self.assertEqual(self.model["probabilities"]["home"],.7)
        self.assertLess(brier(p,"away"),brier(self.model["probabilities"],"away"))
    def test_missing(self):
        self.assertEqual(blend(self.model,None,self.start),self.model["probabilities"])
        self.human.pop("probabilities")
        self.assertEqual(blend(self.model,self.human,self.start),self.model["probabilities"])
    def test_late(self):
        self.human["recorded_at"]=self.start
        with self.assertRaises(ValueError): blend(self.model,self.human,self.start)
    def test_wrong_fixture(self):
        self.human["event_id"]="other"
        with self.assertRaises(ValueError): blend(self.model,self.human,self.start)
    def test_invalid_probabilities(self):
        self.human["probabilities"]["home"]=.9
        with self.assertRaises(ValueError): blend(self.model,self.human,self.start)
    def test_weight_cap(self):
        with self.assertRaises(ValueError): blend(self.model,self.human,self.start,.5)
    def test_hybrid_can_be_worse(self):
        self.assertGreater(brier(blend(self.model,self.human,self.start),"home"),brier(self.model["probabilities"],"home"))
if __name__=="__main__": unittest.main()
