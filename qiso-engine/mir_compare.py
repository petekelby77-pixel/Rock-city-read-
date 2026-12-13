"""Read-only MIR comparison; never modifies original predictions or model output."""
from datetime import datetime
import math

def timestamp(s):
    d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    if d.utcoffset() is None:
        raise ValueError("Timezone required")
    return d

def compare(human, model, result):
    """Compare independently timestamped, matching winner predictions."""
    if not (human["event_id"] == model["event_id"] == result["event_id"]):
        raise ValueError("Fixture mismatch")
    if human["source"] != "human" or model["source"] != "qiso":
        raise ValueError("Source mismatch")
    if result.get("status") != "final" or not result.get("outcome_source"):
        raise ValueError("Verified final result required")
    start = timestamp(result["start_utc"])
    if timestamp(result["verified_at"]) < start:
        raise ValueError("Outcome verification precedes fixture")
    for row in (human, model):
        if timestamp(row["recorded_at"]) >= start:
            raise ValueError("Prediction is not pregame")
        if row["selection"] not in ("home", "away", "draw"):
            raise ValueError("Unsupported selection")
    winner = result["winner"]
    if winner not in ("home", "away", "draw"):
        raise ValueError("Invalid result")
    out = {"event_id": result["event_id"],
           "human_correct": human["selection"] == winner,
           "qiso_correct": model["selection"] == winner,
           "human_brier": None, "qiso_brier": None}
    for row, key in ((human, "human_brier"), (model, "qiso_brier")):
        p = row.get("probabilities")
        if p is None:
            continue
        if set(p) != {"home", "away", "draw"} or not all(
            isinstance(x, (int, float)) and not isinstance(x, bool)
            and math.isfinite(x) and 0 <= x <= 1 for x in p.values()
        ) or abs(sum(p.values()) - 1) > 1e-8:
            raise ValueError("Invalid probabilities")
        out[key] = sum((p[k] - int(k == winner))**2 for k in p)
    return out
