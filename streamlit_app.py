import streamlit as st
import pandas as pd
import json, subprocess, sys, tempfile
from pathlib import Path
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

st.set_page_config(page_title="Rock City Read", page_icon="🏀", layout="wide")
st.title("Rock City Read — QISO")
st.caption("Research only • Independent Python deployment • No Render dependency")
ENGINE = Path(__file__).resolve().parent / "qiso-engine"
SPORTS = ("nfl", "nba", "nhl", "cbb", "cfb", "soccer")

@st.cache_data(ttl=21600, show_spinner=False)
def forecast(sport, day):
    with tempfile.TemporaryDirectory() as tmp:
        cache = Path(tmp) / "cache"
        output = Path(tmp) / "report"
        cache.mkdir()
        subprocess.run([sys.executable, "refresh_qiso.py", "--sport", sport,
            "--as-of", day, "--history-days", "430" if sport == "soccer" else "120",
            "--days", "7", "--output", str(cache)], cwd=ENGINE, check=True, timeout=240,
            capture_output=True, text=True)
        subprocess.run([sys.executable, "run_model_only.py", "--history", str(cache),
            "--output", str(output)], cwd=ENGINE, check=True, timeout=240,
            capture_output=True, text=True)
        return json.loads(next(output.glob("*.json")).read_text())

sport = st.selectbox("Sport", SPORTS, format_func=str.upper)
day = datetime.now(ZoneInfo("America/Los_Angeles")).date().isoformat()
if st.button("Refresh selected sport"):
    forecast.clear()
try:
    with st.spinner("Loading ESPN data and running QISO…"):
        report = forecast(sport, day)
    info = report["sports"].get(sport, {})
    generated = datetime.fromisoformat(report["generated_at_utc"])
    now = datetime.now(timezone.utc)
    if info.get("status") != "validated" or not 0 <= (now-generated).total_seconds() <= 86400:
        st.error("No current validated forecast. Predictions withheld.")
    else:
        rows = [f for f in report["forecasts"] if f["sport"] == sport and
                f.get("pregame_verified") and datetime.fromisoformat(f["start_utc"].replace("Z","+00:00")) > now]
        st.caption("Generated: " + generated.isoformat() + " • ESPN score/form/Elo/rest model")
        if not rows:
            st.info("No verified upcoming fixtures.")
        else:
            st.dataframe(pd.DataFrame([{"Away": f.get("away_name",f["away_team"]),
                "Home": f.get("home_name",f["home_team"]), "Start UTC": f["start_utc"],
                "Away score": round(f["away_score"],1), "Home score": round(f["home_score"],1),
                "Away win %": round(100*f["p_away"],1), "Draw %": round(100*f["p_draw"],1),
                "Home win %": round(100*f["p_home"],1)} for f in rows]),hide_index=True,use_container_width=True)
            st.download_button("Download forecast snapshot",json.dumps(report,indent=2),"qiso-forecast.json","application/json")
except Exception as exc:
    st.error("Forecast unavailable. No fabricated predictions displayed.")
    st.caption(type(exc).__name__)
st.info("Market prices, advanced injury inputs, persistent paper ledger and automated settlement are not yet integrated in this deployment.")
