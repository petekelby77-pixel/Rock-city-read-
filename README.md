# Rock City Read (QISO Terminal)

Vite + React + Tailwind v4 + lucide-react. A terminal-style viewer for QISO model output: live NBA slate, EV/Kelly sizing, calibration, and a parlay card.

## Setup

```bash
npm install
npm run dev          # Vite dev server
npm run build        # refresh src/data/real.json, then build a single-file dist/index.html
npm test             # vitest: odds / Kelly / Monte Carlo utilities
npm run smoke        # headless Chrome against the built file
```

`npm run build` also copies the bundle to `qiso-terminal.html` and `web/` locally; those outputs are gitignored. Serve the built file with `npm run preview` or `python3 -m http.server 8010 --directory web`.

Tailwind is wired through `@tailwindcss/vite` in `vite.config.js` (no separate Tailwind or PostCSS config).

## Tabs

- **Live Slate & Edge Finder** — games with model vs market prices and edges
- **QISO EV & Kelly Calculator** — stake sizing and Monte Carlo; 25% stake cap
- **Model Calibration & Performance** — hold-out calibration (v12 vs v11), paper P&L, and per-sport validation including the 2026-11-25 forecast export
- **Parlay Card** — weekend legs; EV is labelled as an upper bound because it treats legs as independent
- **QISO Architecture Pipeline** — how the model stack is wired

## REAL / MOCK data

A REAL / MOCK switch lives in the header. The app starts on REAL when `src/data/real.json` is present. Append `#mock` to the URL to start on mock data.

Real data is assembled by `scripts/build-data.mjs` into `src/data/real.json` (overridable with `QISO_DAILY_DIR`, `QISO_LEDGER`, `QISO_PARLAY_CSV`, `QISO_V12_RESULTS`, `QISO_FORECASTS`). Rebuild after the paper-trade settlement run to refresh the profit chart.

## Forecast export (2026-11-25)

`src/data/forecasts-2026-11-25.json` is a QISO forecast export (`as_of` 2026-11-25, 421 games across NFL, NBA, NHL, CBB, CFB, and soccer). On REAL data:

- **Live Slate** merges these into the model-only table (after skipping games already quoted or in the daily report). The sport filter includes NHL and soccer. Team names are used when present; otherwise numeric team ids are shown as-is. A P(DRAW) column is included (relevant for soccer).
- **Calibration** has a “Forecast Export Validation by Sport” table with accuracy, Brier, log loss, and each sport’s test window.

The REAL / MOCK switch is unchanged; mock data does not include this export.

Paper research only; not betting advice.
