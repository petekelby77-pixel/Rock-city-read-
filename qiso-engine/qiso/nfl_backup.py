"""Experimental nflverse historical fallback. Never invent ESPN identities."""
import pandas as pd

# ESPN franchise IDs; aliases reflect nflverse historical abbreviations.
TEAM_IDS = dict(zip(
    "ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LV LAC LAR MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS".split(),
    "22 1 33 2 29 3 4 5 6 7 8 9 34 11 30 12 13 24 14 15 16 17 18 19 20 21 23 26 25 27 10 28".split()))
TEAM_IDS.update(OAK="13", SD="24", STL="14", JAC="30", WSH="28", LA="14")
URL = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"

def normalize_finals(raw, day):
    required = {"espn", "gameday", "gametime", "home_team", "away_team",
                "home_score", "away_score", "location"}
    if not required <= set(raw.columns):
        raise ValueError("NFL backup schema changed")
    rows = raw.loc[raw.gameday.astype(str).eq(str(day))]
    if rows.empty:
        raise ValueError("NFL backup cannot establish coverage on requested day")
    out = []
    for row in rows.to_dict("records"):
        if any(pd.isna(row[k]) for k in required):
            raise ValueError("NFL backup missing required identity, time or score")
        event = str(row["espn"]).removesuffix(".0")
        home, away = TEAM_IDS.get(row["home_team"]), TEAM_IDS.get(row["away_team"])
        if not event.isdigit() or not home or not away or home == away:
            raise ValueError("NFL backup invalid identity")
        scores = [float(row[k]) for k in ("home_score", "away_score")]
        if any(not x.is_integer() or not 0 <= x <= 150 for x in scores):
            raise ValueError("NFL backup invalid score")
        start = pd.Timestamp(str(day) + " " + str(row["gametime"]), tz="America/New_York")
        if start.tz_convert("America/Los_Angeles").date().isoformat() != str(day):
            raise ValueError("NFL backup date boundary needs reconciliation")
        if row["location"] not in {"Home", "Neutral"}:
            raise ValueError("NFL backup unknown venue status")
        out.append(dict(event_id=event, date=str(day), start_utc=start.tz_convert("UTC").isoformat(),
                        sport="nfl", home_team=home, away_team=away,
                        home_score=int(scores[0]), away_score=int(scores[1]),
                        neutral_site=row["location"] == "Neutral",
                        home_name=row["home_team"], away_name=row["away_team"], source="nflverse"))
    result = pd.DataFrame(out)
    if result.event_id.duplicated().any():
        raise ValueError("NFL backup duplicate ESPN identities")
    return result

def verify_overlap(primary, backup):
    keys = ["event_id", "home_team", "away_team", "home_score", "away_score"]
    left = primary.dropna(subset=["home_score", "away_score"])[keys].copy()
    right = backup[keys].copy()
    for frame in (left, right):
        for k in keys[:3]:
            frame[k] = frame[k].astype(str)
    if left.event_id.duplicated().any() or right.event_id.duplicated().any():
        raise ValueError("Duplicate overlap identities")
    joined = left.merge(right, on="event_id", suffixes=("_primary", "_backup"))
    if joined.empty or set(left.event_id) != set(right.event_id):
        raise ValueError("NFL backup coverage mismatch")
    for k in keys[1:]:
        if joined[k+"_primary"].ne(joined[k+"_backup"]).any():
            raise ValueError("NFL providers disagree: "+k)
    return len(joined)
