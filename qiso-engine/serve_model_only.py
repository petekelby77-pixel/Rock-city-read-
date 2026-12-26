import os, json, html, threading, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo

ENGINE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get('QISO_SNAPSHOT_DIR', ENGINE.parent / 'qiso-inputs/daily/reports/current_run'))
SPORTS = {'nba':'NBA','cbb':'College Basketball','nhl':'NHL','nfl':'NFL','cfb':'College Football','soccer':'Soccer'}
SPORT_FILES = {'/api/forecasts/'+k+'.json':k for k in SPORTS}
FRESH_SECONDS = 86400
REFRESH_SECONDS = 6 * 3600
RESTORE_TIMEOUT = float(os.environ.get('QISO_RESTORE_TIMEOUT', '15'))
RESTORE_COOLDOWN = float(os.environ.get('QISO_RESTORE_COOLDOWN', '15'))
RESTORE_MAX_BYTES = 4 * 1024 * 1024
PUBLISHED_SNAPSHOT_URL = os.environ.get(
    'QISO_PUBLISHED_SNAPSHOT_URL',
    'https://raw.githubusercontent.com/petekelby77-pixel/Rock-city-read-/refs/heads/backup/qiso-snapshots/qiso-public/independent-latest.json',
)
PUBLISHED_SNAPSHOT_NAME = 'published-latest.json'
ALLOWED_ORIGINS = (
    'https://rock-city-read-gold-preview.onrender.com',
    'https://rock-city-read-live.onrender.com',
    'https://rock-city-read-independent.onrender.com',
)
refresh_lock = threading.Lock()
restore_lock = threading.Lock()
_last_restore_attempt = 0.0

def esc(v): return html.escape(str(v))

def parse_stamp(value):
    stamp = datetime.fromisoformat(str(value).replace('Z', '+00:00'))
    if stamp.tzinfo is None:
        raise ValueError('Missing timezone')
    return stamp.astimezone(timezone.utc)

def snapshot_age_seconds(report, now=None):
    now = now or datetime.now(timezone.utc)
    return (now - parse_stamp(report['generated_at_utc'])).total_seconds()

def is_fresh(report, now=None):
    try:
        age = snapshot_age_seconds(report, now)
    except (KeyError, TypeError, ValueError):
        return False
    return 0 <= age <= FRESH_SECONDS

def validate_report(report, require_fresh=False, now=None):
    if not isinstance(report, dict):
        raise ValueError('Snapshot must be an object')
    generated = parse_stamp(report['generated_at_utc'])
    forecasts = report.get('forecasts')
    if not isinstance(forecasts, list) or not forecasts:
        raise ValueError('Snapshot has no forecasts')
    if require_fresh and not is_fresh(report, now):
        raise ValueError('Snapshot is stale or future dated')
    for row in forecasts:
        if not isinstance(row, dict):
            raise ValueError('Invalid forecast row')
        if not row.get('sport') or row.get('event_id') in (None, ''):
            raise ValueError('Missing event identity')
        parse_stamp(row['start_utc'])
        probs = [row[k] for k in ('p_home', 'p_draw', 'p_away')]
        if any(type(v) not in (int, float) or isinstance(v, bool) or v != v or v < 0 or v > 1 for v in probs):
            raise ValueError('Invalid probability')
        if abs(sum(probs) - 1) > 0.002:
            raise ValueError('Probabilities do not sum to one')
    return generated

def load_latest_report(root=None):
    root = Path(root or ROOT)
    latest = None
    latest_stamp = None
    for path in root.glob('*.json'):
        try:
            report = json.loads(path.read_text())
            stamp = parse_stamp(report['generated_at_utc'])
        except (OSError, ValueError, KeyError, TypeError, json.JSONDecodeError):
            continue
        if latest_stamp is None or stamp > latest_stamp:
            latest, latest_stamp = report, stamp
    if latest is None:
        raise FileNotFoundError('Forecast snapshot unavailable')
    return latest

def upcoming_rows(report, now=None):
    now = now or datetime.now(timezone.utc)
    if not is_fresh(report, now):
        return []
    rows = []
    for forecast in report['forecasts']:
        try:
            if forecast.get('pregame_verified') and parse_stamp(forecast['start_utc']) > now:
                rows.append(forecast)
        except (KeyError, TypeError, ValueError):
            continue
    return rows

def fetch_published_snapshot(url=None, timeout=None):
    url = url or PUBLISHED_SNAPSHOT_URL
    timeout = RESTORE_TIMEOUT if timeout is None else timeout
    request = Request(url, headers={'User-Agent': 'QISO-model-only-restore/1.0', 'Accept': 'application/json'})
    with urlopen(request, timeout=timeout) as response:
        raw = response.read(RESTORE_MAX_BYTES + 1)
    if len(raw) > RESTORE_MAX_BYTES:
        raise ValueError('Published snapshot exceeds limit')
    report = json.loads(raw)
    validate_report(report, require_fresh=True)
    return report

def publish_report(report, root=None, name=PUBLISHED_SNAPSHOT_NAME):
    root = Path(root or ROOT)
    root.mkdir(parents=True, exist_ok=True)
    target = root / name
    fd, tmp_name = tempfile.mkstemp(prefix='.restore-', suffix='.tmp', dir=root)
    try:
        with os.fdopen(fd, 'w') as handle:
            json.dump(report, handle, allow_nan=False)
            handle.write('\n')
        os.replace(tmp_name, target)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise
    return target

def restore_published_snapshot(force=False, url=None, root=None, respect_cooldown=True):
    """Replace a missing or stale local snapshot with the independently published feed."""
    global _last_restore_attempt
    root = Path(root or ROOT)
    try:
        local = load_latest_report(root)
        local_fresh = is_fresh(local)
        local_stamp = parse_stamp(local['generated_at_utc'])
    except (OSError, ValueError, KeyError, TypeError, FileNotFoundError):
        local, local_fresh, local_stamp = None, False, None
    if local_fresh and not force:
        return local
    now = time.monotonic()
    with restore_lock:
        try:
            local = load_latest_report(root)
            local_fresh = is_fresh(local)
            local_stamp = parse_stamp(local['generated_at_utc'])
        except (OSError, ValueError, KeyError, TypeError, FileNotFoundError):
            local, local_fresh, local_stamp = None, False, None
        if local_fresh and not force:
            return local
        if respect_cooldown and not force and _last_restore_attempt and now - _last_restore_attempt < RESTORE_COOLDOWN:
            return local
        try:
            remote = fetch_published_snapshot(url=url)
            remote_stamp = parse_stamp(remote['generated_at_utc'])
            if local_stamp is not None and remote_stamp <= local_stamp:
                print('Published snapshot is not newer than local report; keeping local copy', flush=True)
                return local
            publish_report(remote, root=root)
            print('Restored published snapshot', remote['generated_at_utc'], flush=True)
            return remote
        except Exception as exc:
            print('Published snapshot restore failed; local report preserved:', exc, flush=True)
            return local
        finally:
            if respect_cooldown:
                _last_restore_attempt = time.monotonic()

def ensure_fresh_snapshot():
    try:
        report = load_latest_report()
        if is_fresh(report):
            return report
    except (OSError, ValueError, KeyError, TypeError, FileNotFoundError):
        report = None
    restored = restore_published_snapshot()
    return restored if restored is not None else report

class Handler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        self.do_GET()
    def do_GET(self):
        self.path = urlsplit(self.path).path.rstrip('/') or '/'
        if self.path not in ('/', '/health', '/api/forecasts', '/interactive') and self.path not in SPORT_FILES:
            self.send_error(404); return
        try:
            report = ensure_fresh_snapshot()
            if report is None:
                raise FileNotFoundError('Forecast snapshot unavailable')
            generated = parse_stamp(report['generated_at_utc'])
            now = datetime.now(timezone.utc)
            fresh = is_fresh(report, now)
            rows = upcoming_rows(report, now)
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
                if origin in ALLOWED_ORIGINS:
                    self.send_header('Access-Control-Allow-Origin', origin)
            self.end_headers()
            if self.command != 'HEAD': self.wfile.write(body)
        except (OSError, ValueError, KeyError, IndexError, FileNotFoundError, TypeError):
            self.send_error(503,'Forecast snapshot unavailable')

def refresh_loop():
    while True:
        try:
            report = load_latest_report()
            due = snapshot_age_seconds(report) >= REFRESH_SECONDS
            stale = not is_fresh(report)
        except (OSError, ValueError, KeyError, IndexError, FileNotFoundError, TypeError):
            due = True
            stale = True
        if stale:
            restore_published_snapshot()
            try:
                report = load_latest_report()
                due = snapshot_age_seconds(report) >= REFRESH_SECONDS
            except (OSError, ValueError, KeyError, IndexError, FileNotFoundError, TypeError):
                due = True
        if due and refresh_lock.acquire(blocking=False):
            try:
                day = datetime.now(ZoneInfo('America/Los_Angeles')).date().isoformat()
                for sport in ('nfl','nba','nhl','cbb','cfb','soccer'):
                    subprocess.run([sys.executable,'refresh_qiso.py','--sport',sport,'--as-of',day,'--history-days',str(430 if sport=='soccer' else 120),'--days','7','--output','data/espn_cache'],cwd=ENGINE,check=True,timeout=1800)
                ROOT.mkdir(parents=True,exist_ok=True)
                with tempfile.TemporaryDirectory(dir=ROOT) as stage:
                    subprocess.run([sys.executable,'run_model_only.py','--history','data/espn_cache','--output',stage],cwd=ENGINE,check=True,timeout=1800)
                    report_path = next(Path(stage).glob('*.json'))
                    payload = json.loads(report_path.read_text())
                    if not payload.get('forecasts') or any(v.get('status')!='validated' for v in payload.get('sports',{}).values()):
                        raise ValueError('Incomplete model refresh; preserving previous report')
                    os.replace(report_path, ROOT/report_path.name)
                    print('Runtime refresh published',payload['generated_at_utc'],flush=True)
            except Exception as exc:
                print('Runtime refresh failed; previous report preserved:',exc,flush=True)
            finally:
                refresh_lock.release()
        time.sleep(300)

def serve(host='0.0.0.0', port=None):
    port = int(os.environ.get('PORT','10000') if port is None else port)
    # Restore a published snapshot before accepting traffic so a cold start with a
    # deploy-baked report older than 24h does not immediately 503 callers.
    try:
        report = None
        try:
            report = load_latest_report()
        except (OSError, ValueError, KeyError, TypeError, FileNotFoundError):
            report = None
        if report is None or not is_fresh(report):
            restore_published_snapshot(respect_cooldown=False)
    except Exception as exc:
        print('Startup snapshot restore skipped:', exc, flush=True)
    if os.environ.get('QISO_DISABLE_REFRESH') != '1':
        threading.Thread(target=refresh_loop,daemon=True,name='qiso-refresh').start()
    ThreadingHTTPServer((host, port), Handler).serve_forever()

if __name__ == '__main__':
    serve()
