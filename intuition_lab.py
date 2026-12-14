import math
from datetime import datetime, timezone

WEIGHTS = (0.1, 0.25, 0.5)
OUTCOMES = ("home", "draw", "away")

def probabilities(values):
    p = {k: float(values[k]) for k in OUTCOMES}
    if any(not math.isfinite(v) or v < 0 or v > 1 for v in p.values()) or abs(sum(p.values())-1)>1e-6:
        raise ValueError("Probabilities must sum to one")
    return p

def record(fixture, human, seen_model, note=""):
    now = datetime.now(timezone.utc)
    start = datetime.fromisoformat(fixture["start_utc"].replace("Z","+00:00"))
    if now >= start or not fixture.get("pregame_verified"):
        raise ValueError("Only verified pregame forecasts accepted")
    if type(seen_model) is not bool:
        raise ValueError("Model exposure must be declared")
    model = probabilities({k: fixture["p_"+k] for k in OUTCOMES})
    human = probabilities(human)
    return {"version":"mir-0.1","recorded_utc":now.isoformat(),"fixture":dict(fixture),
            "model":model,"human":human,"seen_model":seen_model,"note":str(note),
            "hybrids":{str(w):{k:(1-w)*model[k]+w*human[k] for k in OUTCOMES} for w in WEIGHTS}}

def evaluate(entry, outcome):
    if outcome not in OUTCOMES:
        raise ValueError("Unknown outcome")
    methods = {"model":entry["model"],"human":entry["human"],**{"hybrid_"+k:v for k,v in entry["hybrids"].items()}}
    return {name:{"brier":sum((v-(k==outcome))**2 for k,v in p.items()),
                  "log_loss":-math.log(max(p[outcome],1e-15)),
                  "correct":int(max(p,key=p.get)==outcome)} for name,p in methods.items()}
