"""Experimental pregame intuition blend. No wagering or production writes."""
from datetime import datetime
import math

def ts(v):
    d=datetime.fromisoformat(v.replace("Z","+00:00"))
    if d.utcoffset() is None: raise ValueError("Timezone required")
    return d

def probs(p):
    if set(p)!={"home","away","draw"} or any(not isinstance(v,(int,float)) or isinstance(v,bool) or not math.isfinite(v) or not 0<=v<=1 for v in p.values()) or abs(sum(p.values())-1)>1e-8:
        raise ValueError("Invalid probabilities")
    return dict(p)

def blend(model,human,start_utc,weight=.10):
    """Fixed experimental weight; no fitting on evaluation outcomes."""
    p=probs(model["probabilities"])
    start=ts(start_utc)
    if ts(model["recorded_at"])>=start: raise ValueError("Late model")
    if not 0<=weight<=.25: raise ValueError("Experimental weight cap")
    if human is None: return p
    if human["event_id"]!=model["event_id"] or human["source"]!="human" or ts(human["recorded_at"])>=start:
        raise ValueError("Invalid intuition record")
    q=human.get("probabilities")
    if q is None: return p
    q=probs(q)
    return {k:(1-weight)*p[k]+weight*q[k] for k in p}

def brier(p,winner):
    p=probs(p)
    if winner not in p: raise ValueError("Invalid outcome")
    return sum((v-int(k==winner))**2 for k,v in p.items())
