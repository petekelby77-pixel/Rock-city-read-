"""Cold-start and snapshot restore tests for serve_model_only.py."""
import json
import os
import tempfile
import threading
import unittest
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import serve_model_only as serve


ORIGIN = 'https://rock-city-read-gold-preview.onrender.com'


def iso(moment):
    return moment.astimezone(timezone.utc).isoformat()


def forecast(**overrides):
    start = datetime.now(timezone.utc) + timedelta(hours=6)
    row = {
        'sport': 'nfl',
        'event_id': '401772001',
        'start_utc': iso(start),
        'date': start.date().isoformat(),
        'home_name': 'Home',
        'away_name': 'Away',
        'home_team': '1',
        'away_team': '2',
        'home_score': 21.0,
        'away_score': 24.0,
        'p_home': 0.4,
        'p_draw': 0.1,
        'p_away': 0.5,
        'pregame_verified': True,
    }
    row.update(overrides)
    return row


def report(generated, forecasts=None, **extra):
    payload = {
        'as_of': generated.date().isoformat(),
        'generated_at_utc': iso(generated),
        'forecasts': forecasts if forecasts is not None else [forecast()],
        'sports': {sport: {'status': 'validated'} for sport in serve.SPORTS},
    }
    payload.update(extra)
    return payload


class SnapshotFeed:
    def __init__(self, payload=None, status=200, body=None):
        self.payload = payload
        self.status = status
        self.body = body
        self.hits = 0
        feed = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                feed.hits += 1
                if feed.body is not None:
                    raw = feed.body
                elif feed.payload is None:
                    raw = b'{"error":"missing"}'
                else:
                    raw = json.dumps(feed.payload).encode()
                self.send_response(feed.status)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(raw)

            def log_message(self, format, *args):
                return

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}/independent-latest.json'

    def close(self):
        self.server.shutdown()
        self.server.server_close()


class ModelOnlyServer:
    def __init__(self):
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), serve.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = f'http://127.0.0.1:{self.server.server_address[1]}'

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def request(self, path, origin=ORIGIN, method='GET'):
        req = Request(self.base + path, headers={'Origin': origin}, method=method)
        try:
            with urlopen(req, timeout=10) as response:
                return response.status, dict(response.headers), response.read()
        except HTTPError as exc:
            return exc.code, dict(exc.headers), exc.read()


class ServeModelOnlyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.original_root = serve.ROOT
        self.original_url = serve.PUBLISHED_SNAPSHOT_URL
        self.original_cooldown = serve.RESTORE_COOLDOWN
        serve.ROOT = self.root
        serve.RESTORE_COOLDOWN = 0
        serve._last_restore_attempt = 0.0
        self.feed = None
        self.app = None

    def tearDown(self):
        if self.app:
            self.app.close()
        if self.feed:
            self.feed.close()
        serve.ROOT = self.original_root
        serve.PUBLISHED_SNAPSHOT_URL = self.original_url
        serve.RESTORE_COOLDOWN = self.original_cooldown
        serve._last_restore_attempt = 0.0
        self.tmp.cleanup()

    def write_local(self, payload, name='2026-12-20-model-only.json'):
        (self.root / name).write_text(json.dumps(payload))

    def start_app(self):
        self.app = ModelOnlyServer()
        return self.app

    def test_import_does_not_bind_or_refresh(self):
        self.assertTrue(callable(serve.serve))
        self.assertFalse(any(t.name == 'qiso-refresh' and t.is_alive() for t in threading.enumerate()))

    def test_fresh_local_snapshot_is_served_without_restore(self):
        fresh = report(datetime.now(timezone.utc) - timedelta(hours=2))
        self.write_local(fresh)
        self.feed = SnapshotFeed(report(datetime.now(timezone.utc) - timedelta(minutes=5), [forecast(event_id='remote')]))
        serve.PUBLISHED_SNAPSHOT_URL = self.feed.url
        app = self.start_app()
        status, headers, body = app.request('/api/forecasts')
        payload = json.loads(body)
        self.assertEqual(status, 200)
        self.assertEqual(payload['generated_at_utc'], serve.parse_stamp(fresh['generated_at_utc']).isoformat())
        self.assertEqual(payload['forecasts'][0]['event_id'], '401772001')
        self.assertEqual(headers.get('Access-Control-Allow-Origin'), ORIGIN)
        self.assertEqual(self.feed.hits, 0)

    def test_cold_start_stale_baked_snapshot_restores_published_feed(self):
        stale = report(datetime.now(timezone.utc) - timedelta(hours=30), [forecast(event_id='baked')])
        published = report(datetime.now(timezone.utc) - timedelta(hours=1), [forecast(event_id='published')])
        self.write_local(stale)
        self.feed = SnapshotFeed(published)
        serve.PUBLISHED_SNAPSHOT_URL = self.feed.url

        # Simulate process boot: restore before the first caller arrives.
        serve.restore_published_snapshot(respect_cooldown=False)
        app = self.start_app()

        health_status, health_headers, health_body = app.request('/health')
        health = json.loads(health_body)
        self.assertEqual(health_status, 200)
        self.assertTrue(health['fresh'])
        self.assertGreaterEqual(health['upcoming'], 1)
        self.assertEqual(health_headers.get('Access-Control-Allow-Origin'), ORIGIN)

        status, headers, body = app.request('/api/forecasts')
        payload = json.loads(body)
        age = (datetime.now(timezone.utc) - serve.parse_stamp(payload['generated_at_utc'])).total_seconds()
        self.assertEqual(status, 200)
        self.assertGreaterEqual(age, 0)
        self.assertLessEqual(age, 86400)
        self.assertEqual(headers.get('Access-Control-Allow-Origin'), ORIGIN)
        self.assertEqual(headers.get('Cache-Control'), 'no-store')
        self.assertEqual(len(payload['forecasts']), 1)
        row = payload['forecasts'][0]
        self.assertEqual(row['event_id'], 'published')
        self.assertTrue(row['pregame_verified'])
        self.assertGreater(serve.parse_stamp(row['start_utc']), datetime.now(timezone.utc))
        probs = [row['p_home'], row['p_draw'], row['p_away']]
        self.assertTrue(all(isinstance(v, (int, float)) and 0 <= v <= 1 for v in probs))
        self.assertAlmostEqual(sum(probs), 1.0, places=3)
        self.assertTrue((self.root / serve.PUBLISHED_SNAPSHOT_NAME).exists())

    def test_request_path_restores_when_startup_restore_was_skipped(self):
        stale = report(datetime.now(timezone.utc) - timedelta(hours=36))
        published = report(datetime.now(timezone.utc) - timedelta(minutes=20), [forecast(event_id='late-restore')])
        self.write_local(stale)
        self.feed = SnapshotFeed(published)
        serve.PUBLISHED_SNAPSHOT_URL = self.feed.url
        app = self.start_app()
        status, _, body = app.request('/api/forecasts')
        payload = json.loads(body)
        self.assertEqual(status, 200)
        self.assertEqual(payload['forecasts'][0]['event_id'], 'late-restore')

    def test_stale_local_and_stale_published_snapshot_still_503(self):
        stale_local = report(datetime.now(timezone.utc) - timedelta(hours=40))
        stale_remote = report(datetime.now(timezone.utc) - timedelta(hours=30), [forecast(event_id='old-remote')])
        self.write_local(stale_local)
        self.feed = SnapshotFeed(stale_remote)
        serve.PUBLISHED_SNAPSHOT_URL = self.feed.url
        app = self.start_app()
        health_status, _, health_body = app.request('/health')
        api_status, api_headers, api_body = app.request('/api/forecasts')
        self.assertEqual(health_status, 503)
        self.assertFalse(json.loads(health_body)['fresh'])
        self.assertEqual(api_status, 503)
        self.assertEqual(json.loads(api_body)['forecasts'], [])
        self.assertEqual(api_headers.get('Access-Control-Allow-Origin'), ORIGIN)
        self.assertFalse((self.root / serve.PUBLISHED_SNAPSHOT_NAME).exists())

    def test_invalid_published_snapshot_is_rejected(self):
        stale = report(datetime.now(timezone.utc) - timedelta(hours=28))
        self.write_local(stale)
        bad = report(datetime.now(timezone.utc) - timedelta(minutes=10), [forecast(p_home=0.9, p_draw=0.9, p_away=0.9)])
        self.feed = SnapshotFeed(bad)
        serve.PUBLISHED_SNAPSHOT_URL = self.feed.url
        app = self.start_app()
        status, _, _ = app.request('/api/forecasts')
        self.assertEqual(status, 503)
        self.assertFalse((self.root / serve.PUBLISHED_SNAPSHOT_NAME).exists())

    def test_future_dated_published_snapshot_is_rejected(self):
        stale = report(datetime.now(timezone.utc) - timedelta(hours=28))
        self.write_local(stale)
        future = report(datetime.now(timezone.utc) + timedelta(hours=2))
        self.feed = SnapshotFeed(future)
        serve.PUBLISHED_SNAPSHOT_URL = self.feed.url
        restored = serve.restore_published_snapshot(respect_cooldown=False)
        self.assertEqual(restored['generated_at_utc'], stale['generated_at_utc'])
        self.assertFalse((self.root / serve.PUBLISHED_SNAPSHOT_NAME).exists())

    def test_older_published_snapshot_does_not_replace_newer_local(self):
        local = report(datetime.now(timezone.utc) - timedelta(hours=3), [forecast(event_id='newer-local')])
        remote = report(datetime.now(timezone.utc) - timedelta(hours=5), [forecast(event_id='older-remote')])
        self.write_local(local)
        self.feed = SnapshotFeed(remote)
        serve.PUBLISHED_SNAPSHOT_URL = self.feed.url
        restored = serve.restore_published_snapshot(force=True, respect_cooldown=False)
        self.assertEqual(restored['forecasts'][0]['event_id'], 'newer-local')
        self.assertFalse((self.root / serve.PUBLISHED_SNAPSHOT_NAME).exists())

    def test_started_and_unverified_games_are_withheld(self):
        now = datetime.now(timezone.utc)
        rows = [
            forecast(event_id='upcoming'),
            forecast(event_id='started', start_utc=iso(now - timedelta(hours=1))),
            forecast(event_id='unverified', pregame_verified=False),
        ]
        self.write_local(report(now - timedelta(hours=1), rows))
        app = self.start_app()
        status, _, body = app.request('/api/forecasts')
        payload = json.loads(body)
        self.assertEqual(status, 200)
        self.assertEqual([row['event_id'] for row in payload['forecasts']], ['upcoming'])

    def test_missing_snapshot_without_published_feed_returns_503(self):
        serve.PUBLISHED_SNAPSHOT_URL = 'http://127.0.0.1:1/missing.json'
        app = self.start_app()
        status, _, _ = app.request('/health')
        self.assertEqual(status, 503)

    def test_sport_download_and_cors_allowlist(self):
        rows = [forecast(sport='nba', event_id='nba-1'), forecast(sport='nfl', event_id='nfl-1')]
        self.write_local(report(datetime.now(timezone.utc) - timedelta(minutes=15), rows))
        app = self.start_app()
        status, headers, body = app.request('/api/forecasts/nba.json')
        payload = json.loads(body)
        self.assertEqual(status, 200)
        self.assertEqual([row['event_id'] for row in payload['forecasts']], ['nba-1'])
        self.assertEqual(headers.get('Access-Control-Allow-Origin'), ORIGIN)
        denied_status, denied_headers, _ = app.request('/api/forecasts', origin='https://evil.example')
        self.assertEqual(denied_status, 200)
        self.assertIsNone(denied_headers.get('Access-Control-Allow-Origin'))

    def test_newest_snapshot_wins_over_filename_order(self):
        older = report(datetime.now(timezone.utc) - timedelta(hours=4), [forecast(event_id='older')])
        newer = report(datetime.now(timezone.utc) - timedelta(hours=1), [forecast(event_id='newer')])
        self.write_local(older, 'zzz-old-name.json')
        self.write_local(newer, 'aaa-new-name.json')
        loaded = serve.load_latest_report(self.root)
        self.assertEqual(loaded['forecasts'][0]['event_id'], 'newer')


if __name__ == '__main__':
    unittest.main()
