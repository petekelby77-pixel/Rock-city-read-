"""Publish a verified report using a server-only Supabase credential."""
import argparse
import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode

def main():
    p = argparse.ArgumentParser()
    p.add_argument("report", type=Path)
    p.add_argument("--model-version", required=True)
    p.add_argument("--validate-only", action="store_true")
    args = p.parse_args()
    report = json.loads(args.report.read_text())
    generated = datetime.fromisoformat(report["generated_at_utc"])
    age = (datetime.now(timezone.utc)-generated).total_seconds()
    if not 0 <= age <= 86400:
        raise ValueError("Report is stale or future dated")
    rows = report["forecasts"]
    if not rows:
        raise ValueError("Empty report")
    seen = set()
    for row in rows:
        identity = (row["sport"], row["event_id"])
        if identity in seen or row["pregame_verified"] is not True:
            raise ValueError("Invalid forecast identity or status")
        seen.add(identity)
        if report["sports"][row["sport"]]["status"] != "validated":
            raise ValueError("Unvalidated sport")
        probs = [row[k] for k in ("p_home","p_draw","p_away")]
        if not all(math.isfinite(v) and 0 <= v <= 1 for v in probs) or abs(sum(probs)-1)>1e-8:
            raise ValueError("Invalid probabilities")
        if not all(math.isfinite(row[k]) for k in ("home_score","away_score")):
            raise ValueError("Invalid score")
        if datetime.fromisoformat(row["start_utc"]) <= generated:
            raise ValueError("Non-pregame forecast")
    print("Validated", len(rows), "forecasts")
    if args.validate_only:
        return
    base = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    if not base.startswith("https://"):
        raise ValueError("HTTPS required")
    endpoint = base + "/rest/v1/qiso_engine_snapshot"
    headers = {"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"}
    record = dict(generated_at=report["generated_at_utc"],model_version=args.model_version,source="espn",payload=report,forecast_count=len(rows))
    req = Request(endpoint+"?on_conflict=generated_at",data=json.dumps(record,allow_nan=False).encode(),headers={**headers,"Prefer":"resolution=ignore-duplicates,return=minimal"},method="POST")
    with urlopen(req,timeout=30) as response:
        if response.status not in (200,201,204):
            raise RuntimeError("Publication failed")
    query = urlencode({"generated_at":"eq."+record["generated_at"],"select":"payload,forecast_count,model_version,source"})
    with urlopen(Request(endpoint+"?"+query,headers=headers),timeout=30) as response:
        saved = json.load(response)
    if len(saved)!=1 or any(saved[0][k]!=record[k] for k in ("payload","forecast_count","model_version","source")):
        raise RuntimeError("Database readback mismatch")
    print("Database publication verified",len(rows))

if __name__ == "__main__":
    main()
