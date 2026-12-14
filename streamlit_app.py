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

# Private historical archive: fail closed unless owner authentication is configured.
if st.sidebar.checkbox("Private intuition history", value=False):
    st.header("Rock City Intuition — Historical Archive")
    try:
        cfg = st.secrets["mir_archive"]
        owner = str(cfg["owner_subject"])
        issuer = str(cfg["owner_issuer"])
        if not owner or not issuer:
            st.error("Owner authentication is not configured.")
            st.stop()
        if not st.user.is_logged_in:
            if st.button("Sign in to view private history"):
                st.login()
            st.stop()
        if st.user.get("sub") != owner or st.user.get("iss") != issuer:
            st.error("This account is not authorized to view the archive.")
            st.stop()
        if st.button("Sign out"):
            st.logout()
        import psycopg
        with psycopg.connect(str(cfg["dsn"]), sslmode="verify-full", sslrootcert=str(cfg["sslrootcert"]), connect_timeout=8, options="-c default_transaction_read_only=on -c statement_timeout=10000") as conn:
            with conn.cursor() as cur:
                cur.execute("select source_name, count(*) from mir_private.archive_rows group by source_name order by source_name")
                counts = cur.fetchall()
                st.metric("Archived research records", sum(n for _,n in counts))
                st.dataframe(pd.DataFrame(counts, columns=["Source","Records"]), hide_index=True)
                st.caption("Historical observations are retrospective and not independently outcome-verified.")
                if counts:
                    selected = st.selectbox("Historical dataset", [name for name,_ in counts])
                    cur.execute("select row_number,payload from mir_private.archive_rows where source_name=%s order by row_number", (selected,))
                    history = [{"row_number":n, **payload} for n,payload in cur.fetchall()]
                    st.dataframe(pd.DataFrame(history), hide_index=True)
    except Exception:
        st.warning("Private archive connection is not configured or unavailable. No historical data is exposed.")
    st.stop()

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
            if st.checkbox("Show QISO forecasts", value=False):
                st.dataframe(pd.DataFrame([{"Away": f.get("away_name",f["away_team"]),
                    "Home": f.get("home_name",f["home_team"]), "Start UTC": f["start_utc"],
                    "Away score": round(f["away_score"],1), "Home score": round(f["home_score"],1),
                    "Away win %": round(100*f["p_away"],1), "Draw %": round(100*f["p_draw"],1),
                    "Home win %": round(100*f["p_home"],1)} for f in rows]),hide_index=True,use_container_width=True)
            st.subheader("Rock City Intuition — MIR")
            st.caption("Research only. Enter your own probabilities before revealing QISO. No bets are placed.")
            from intuition_lab import record
            if "mir_entries" not in st.session_state:
                st.session_state.mir_entries = {}
            f = st.selectbox("Choose a matchup", rows, format_func=lambda x: x.get("away_name",x["away_team"])+" at "+x.get("home_name",x["home_team"])+" — "+x["start_utc"])
            key = str(f["sport"])+":"+str(f["event_id"])
            with st.form("mir_entry_"+key):
                home = st.number_input("Home win probability (%)",0,100,50)
                draw = st.number_input("Draw probability (%)",0,100,0,disabled=sport not in ("nfl","soccer"))
                seen = st.radio("Have you already seen QISO's forecast for this game?",["Not answered","Yes","No"])
                note = st.text_area("Reason or intuitive observation (optional)")
                submitted = st.form_submit_button("Record intuition")
            st.caption("Away win probability: remaining percentage after home and draw.")
            if submitted:
                if key in st.session_state.mir_entries:
                    st.warning("Original entry already recorded in this session.")
                elif seen == "Not answered" or home+draw>100:
                    st.error("Declare model exposure and enter valid percentages.")
                else:
                    try:
                        entry = record(f, {"home":home/100,"draw":draw/100,"away":(100-home-draw)/100},seen=="Yes",note)
                        st.session_state.mir_entries[key] = entry
                        st.success("Pregame intuition recorded for this session.")
                    except ValueError as err:
                        st.error(str(err))
            if key in st.session_state.mir_entries:
                entry=st.session_state.mir_entries[key]
                st.dataframe(pd.DataFrame({"QISO":entry["model"],"Intuition":entry["human"],**{"Hybrid "+w:v for w,v in entry["hybrids"].items()}}).T*100)
            st.warning("Session-only records: download your research ledger before closing or restarting the app. Permanent storage is not connected.")
            st.download_button("Download intuition research ledger",json.dumps(list(st.session_state.mir_entries.values()),indent=2),"mir-ledger.json","application/json")
            st.download_button("Download forecast snapshot",json.dumps(report,indent=2),"qiso-forecast.json","application/json")
except Exception as exc:
    st.error("Forecast unavailable. No fabricated predictions displayed.")
    st.caption(type(exc).__name__)
st.info("Market prices, advanced injury inputs, persistent paper ledger and automated settlement are not yet integrated in this deployment.")
