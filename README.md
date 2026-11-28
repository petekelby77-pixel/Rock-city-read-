# Rock City Read (QISO Terminal)

Vite + React + Tailwind v4 + lucide-react. A terminal-style viewer for QISO model output: live NBA slate, EV/Kelly sizing, calibration, and a parlay card.

## Setup

```bash
npm install
npm run dev          # Vite dev server
npm run build        # refresh src/data/real.json, then build a single-file dist/index.html
npm test             # vitest: odds / Kelly / Monte Carlo / forecast + research helpers
npm run test:py      # unittest for scripts/build_research.py (needs python3, numpy, pandas)
npm run research     # rebuild src/data/research.json from the QISO-improve backtest files
npm run smoke        # headless Chrome against the built file
```

`npm run build` also copies the bundle to `qiso-terminal.html` and `web/` locally; those outputs are gitignored. Serve the built file with `npm run preview` or `python3 -m http.server 8010 --directory web`.

Tailwind is wired through `@tailwindcss/vite` in `vite.config.js` (no separate Tailwind or PostCSS config).

## Tabs

- **Live Slate & Edge Finder** — games with model vs market prices and edges
- **QISO EV & Kelly Calculator** — stake sizing and Monte Carlo; 25% stake cap
- **Model Calibration & Performance** — hold-out calibration (v12 vs v11), paper P&L, and per-sport validation including the 2026-11-25 forecast export
- **Research** — offline research report from QISO's real walk-forward backtest (see below)
- **Parlay Card** — weekend legs; EV is labelled as an upper bound because it treats legs as independent
- **QISO Architecture Pipeline** — how the model stack is wired

## REAL / MOCK data

A REAL / MOCK switch lives in the header. The app starts on REAL when `src/data/real.json` is present. Append `#mock` to the URL to start on mock data.

Real data is assembled by `scripts/build-data.mjs` into `src/data/real.json` (overridable with `QISO_DAILY_DIR`, `QISO_LEDGER`, `QISO_PARLAY_CSV`, `QISO_V12_RESULTS`, `QISO_FORECASTS`). Rebuild after the paper-trade settlement run to refresh the profit chart.

## Research tab

A research-report view in the style of a local "QISO Research Dashboard": header + `COMPLETED GAMES · NOT LIVE` pill, a *Research only* disclaimer, then

- **Full-sample prequential scores** — one card per sport and model (home-win baseline, QISO v11, QISO v12, closing market): accuracy, games, Brier, log loss. Every game is scored with a forecast made only from earlier results.
- **Final 25% chronological holdout** — the latest quarter of each sport's walk-forward games (inside the untouched hold-out seasons).
- **Untouched hold-out seasons** — v11 vs v12 vs closing market, with the recorded 95% bootstrap intervals and the market blend.
- **Daily grading scorecard** — recorded rows from `scorecard.csv`.
- **Most recent historical games** — real final scores with each model's pregame P(home win) and whether v12 called it.

Leagues: NBA, NCAAB, NFL, NCAAF, NHL and EPL (soccer). NHL is scored 2-way like the others; **EPL is scored 3-way (home / draw / away)** — draws are kept, accuracy is the most likely outcome, Brier is the multi-class sum, and its market line is the de-vigged 1X2 closing odds from football-data.co.uk — so EPL numbers are not comparable with the 2-way leagues. NHL and EPL come from the user's research bundle (see `research/USER_BUNDLE.md` in QISO-improve). REAL data only (the MOCK dataset shows a placeholder). Missing values show as `—`; nothing is invented.

Data comes from `scripts/build_research.py` (Python 3 + numpy + pandas), which reads the per-game prediction arrays in `QISO-improve` (`research/results/*_probs.npy`, `*_v12_*.npy`, `summary.json`, `research/data/*_games.csv`, `scorecard.csv`; read-only; override the folder with `QISO_IMPROVE_DIR`) and writes `src/data/research.json`. It first checks that the arrays reproduce the recorded hold-out metrics, and skips a sport that doesn't. `npm run build` refreshes it; without Python or the source folder the committed `research.json` is used.

Caveats: research only, not betting advice, no guarantee of profitability. v12 settings were tuned on the tune seasons, so full-sample v12 scores are optimistic; closing-market rows only cover games with a line (ESPN, or football-data.co.uk for the EPL); a footnote records the NFL nflverse-history candidate that is not in the table; QISO is still behind the closing market on the hold-out seasons. The Calibration tab's 1,314-game pool is a different, smaller sample (the daily report's in-season hold-out).

## Forecast export (2026-11-25)

`src/data/forecasts-2026-11-25.json` is a QISO forecast export (`as_of` 2026-11-25, 421 games across NFL, NBA, NHL, CBB, CFB, and soccer). On REAL data:

- **Live Slate** merges these into the model-only table (after skipping games already quoted or in the daily report). The sport filter includes NHL and soccer. Team names are used when present; otherwise numeric team ids are shown as-is. A P(DRAW) column is included (relevant for soccer).
- **Calibration** has a “Forecast Export Validation by Sport” table with accuracy, Brier, log loss, and each sport’s test window.

The REAL / MOCK switch is unchanged; mock data does not include this export.

Paper research only; not betting advice.
