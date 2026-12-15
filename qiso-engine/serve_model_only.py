import os, json, html
from pathlib import Path
from urllib.parse import urlsplit
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent.parent / 'qiso-inputs/daily/reports/current_run'
SPORTS = {'nba':'NBA','cbb':'College Basketball','nhl':'NHL','nfl':'NFL','cfb':'College Football','soccer':'Soccer'}
SPORT_FILES = {'/api/forecasts/'+k+'.json':k for k in SPORTS}
def esc(v): return html.escape(str(v))
class Handler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        self.do_GET()
    def do_GET(self):
        self.path = urlsplit(self.path).path.rstrip('/') or '/'
        if self.path not in ('/', '/health', '/api/forecasts', '/interactive') and self.path not in SPORT_FILES:
            self.send_error(404); return
        try:
            report=json.loads(sorted(ROOT.glob('*.json'))[-1].read_text())
            generated=datetime.fromisoformat(report['generated_at_utc'])
            now=datetime.now(timezone.utc)
            fresh=0 <= (now-generated).total_seconds() <= 86400
            rows=[f for f in report['forecasts'] if f.get('pregame_verified') and datetime.fromisoformat(f['start_utc'].replace('Z','+00:00'))>now] if fresh else []
            if self.path=='/health':
                body=json.dumps({'fresh':fresh,'upcoming':len(rows)}).encode()
                self.send_response(200 if fresh else 503); self.send_header('Content-Type','application/json')
            elif self.path=='/api/forecasts' or self.path in SPORT_FILES:
                if self.path in SPORT_FILES:
                    rows=[f for f in rows if f['sport'].lower()==SPORT_FILES[self.path]]
                body=json.dumps({'generated_at_utc':generated.isoformat(),'forecasts':rows},allow_nan=False).encode()
                self.send_response(200 if fresh else 503); self.send_header('Content-Type','application/json')
            elif self.path=='/interactive':
                body=Path(__file__).with_name('dashboard.html').read_bytes()
                self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8')
            else:
                def make_table(rows): return ''.join('<tr>'+''.join('<td>'+esc(v)+'</td>' for v in (f['sport'].upper(), f['start_utc'],f.get('away_name',f['away_team']),f.get('home_name',f['home_team']),f"{f['away_score']:.1f} – {f['home_score']:.1f}",f"{f['p_away']:.1%}",f"{f['p_draw']:.1%}",f"{f['p_home']:.1%}"))+'</tr>' for f in rows)
                sections=[]
                for sport,label in SPORTS.items():
                    group=[f for f in rows if f['sport'].lower()==sport]
                    sections.append('<details open><summary>'+esc(label)+' ('+str(len(group))+')</summary><p><a href="/api/forecasts/'+sport+'.json" download="'+sport+'.json">Download '+esc(label)+' predictions (JSON)</a></p>' + ('<div><table><thead><tr><th>Sport</th><th>Start UTC</th><th>Away</th><th>Home</th><th>Projected score (away–home)</th><th>Away win</th><th>Draw</th><th>Home win</th></tr></thead><tbody>'+make_table(group)+'</tbody></table></div>' if group else '<p>No verified upcoming predictions.</p>')+'</details>')
                other=[f for f in rows if f['sport'].lower() not in SPORTS]
                if other: sections.append('<h2>Other sports</h2><div><table>'+make_table(other)+'</table></div>')
                status='Current snapshot' if fresh else 'STALE — forecasts withheld; refresh required'
                body=('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Rock City Read — Model only</title><style>body{background:#121212;color:#eee;font:16px system-ui;margin:24px}h1{color:#e2cc9c}table{border-collapse:collapse;white-space:nowrap}td,th{padding:10px;border-bottom:1px solid #555;text-align:left}div{overflow:auto}details{border:1px solid #555;border-radius:10px;padding:14px;margin:14px 0}summary{color:#e2cc9c;font-weight:bold;cursor:pointer}a{color:#e2cc9c}</style><h1>Rock City Read — Model only</h1><p>'+esc(status)+' · Generated '+esc(generated.isoformat())+'</p><p>Research only. Market prices, edge and settlement tracking unavailable. Score/form/Elo/rest model; injuries and advanced inputs not verified. Forecasts withheld when stale.</p><p>Upcoming forecasts: '+str(len(rows))+'</p>'+''.join(sections)+'</html>').encode()
                self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Cache-Control','no-store');
            if self.path in ('/api/forecasts','/health') or self.path in SPORT_FILES:
                origin = self.headers.get('Origin')
                self.send_header('Vary', 'Origin')
                if origin in ('https://rock-city-read-gold-preview.onrender.com', 'https://rock-city-read-live.onrender.com', 'https://rock-city-read-independent.onrender.com'):
                    self.send_header('Access-Control-Allow-Origin', origin)
            self.end_headers()
            if self.command != 'HEAD': self.wfile.write(body)
        except (OSError, ValueError, KeyError, IndexError):
            self.send_error(503,'Forecast snapshot unavailable')
# Refresh actual model inputs while the service is awake, without redeploying.
import threading, subprocess, sys, tempfile, time
from zoneinfo import ZoneInfo
ENGINE = Path(__file__).resolve().parent
REFRESH_SECONDS = 6 * 3600
refresh_lock = threading.Lock()
def refresh_loop():
    while True:
        try:
            latest = sorted(ROOT.glob('*.json'))[-1]
            generated = datetime.fromisoformat(json.loads(latest.read_text())['generated_at_utc'])
            due = (datetime.now(timezone.utc)-generated).total_seconds() >= REFRESH_SECONDS
        except (OSError, ValueError, KeyError, IndexError):
            due = True
        if due and refresh_lock.acquire(blocking=False):
            try:
                day = datetime.now(ZoneInfo('America/Los_Angeles')).date().isoformat()
                for sport in ('nfl','nba','nhl','cbb','cfb','soccer'):
                    subprocess.run([sys.executable,'refresh_qiso.py','--sport',sport,'--as-of',day,'--history-days',str(430 if sport=='soccer' else 120),'--days','7','--output','data/espn_cache'],cwd=ENGINE,check=True,timeout=1800)
                ROOT.mkdir(parents=True,exist_ok=True)
                with tempfile.TemporaryDirectory(dir=ROOT) as stage:
                    subprocess.run([sys.executable,'run_model_only.py','--history','data/espn_cache','--output',stage],cwd=ENGINE,check=True,timeout=1800)
                    report = next(Path(stage).glob('*.json'))
                    payload = json.loads(report.read_text())
                    if not payload.get('forecasts') or any(v.get('status')!='validated' for v in payload.get('sports',{}).values()):
                        raise ValueError('Incomplete model refresh; preserving previous report')
                    os.replace(report,ROOT/report.name)
                    print('Runtime refresh published',payload['generated_at_utc'],flush=True)
            except Exception as exc:
                print('Runtime refresh failed; previous report preserved:',exc,flush=True)
            finally:
                refresh_lock.release()
        time.sleep(300)
threading.Thread(target=refresh_loop,daemon=True,name='qiso-refresh').start()

ThreadingHTTPServer(('0.0.0.0',int(os.environ.get('PORT','10000'))),Handler).serve_forever()
