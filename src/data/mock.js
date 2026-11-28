// MOCK DATA (from the original Gemini Canvas draft). Illustrative only - NOT real QISO output.

export const MOCK_MATCHUPS = [
  {
    id: 'nba-bos-den',
    sport: 'NBA',
    time: '7:30 PM EST',
    away: 'Boston Celtics',
    home: 'Denver Nuggets',
    pickSide: 'Boston Celtics ML',
    americanOdds: +118,
    marketNoVigProb: 0.448,
    qisoWinProb: 0.514,
    confidence: 92,
    alertType: 'steam',
    alertText: 'Sharp steam detected: Line moved from +135 to +118 on high syndicate volume.',
    projectedScore: { away: 116.4, home: 113.8, total: 230.2 },
    lineHistory: [
      { time: '09:00', prob: 42.5 },
      { time: '11:30', prob: 43.1 },
      { time: '14:00', prob: 44.0 },
      { time: '16:15', prob: 45.2 },
      { time: '18:30', prob: 44.8 }
    ],
    drivers: [
      { label: 'Defensive Rim Deterrence Delta', impact: '+3.4%', positive: true },
      { label: 'Altitude Rest Adjustment (2nd Night B2B)', impact: '+2.1%', positive: true },
      { label: 'Opponent 3PT Variance Regression', impact: '+1.8%', positive: true },
      { label: 'Bench Net Rating Differential', impact: '-0.7%', positive: false }
    ]
  },
  {
    id: 'nfl-buf-kc',
    sport: 'NFL',
    time: '4:25 PM EST',
    away: 'Buffalo Bills',
    home: 'Kansas City Chiefs',
    pickSide: 'Buffalo Bills +2.5 (-108)',
    americanOdds: -108,
    marketNoVigProb: 0.502,
    qisoWinProb: 0.558,
    confidence: 88,
    alertType: 'injury',
    alertText: 'Injury model update: KC starting LT downgraded to Questionable (ankle).',
    projectedScore: { away: 26.8, home: 26.1, total: 52.9 },
    lineHistory: [
      { time: 'Tue', prob: 48.0 },
      { time: 'Wed', prob: 48.5 },
      { time: 'Thu', prob: 49.6 },
      { time: 'Fri', prob: 50.5 },
      { time: 'Sat', prob: 50.2 }
    ],
    drivers: [
      { label: 'Early-Down EPA / Play Advantage', impact: '+3.1%', positive: true },
      { label: 'Pressure Rate vs Backup Tackle Projection', impact: '+2.4%', positive: true },
      { label: 'Red Zone TD Conversion Efficiency', impact: '+1.1%', positive: true },
      { label: 'Home Field Crowd Noise Penalty', impact: '-1.0%', positive: false }
    ]
  },
  {
    id: 'nhl-edm-fla',
    sport: 'NHL',
    time: '8:00 PM EST',
    away: 'Edmonton Oilers',
    home: 'Florida Panthers',
    pickSide: 'Edmonton Oilers ML',
    americanOdds: +132,
    marketNoVigProb: 0.418,
    qisoWinProb: 0.472,
    confidence: 84,
    alertType: 'value',
    alertText: 'Public 74% on FLA; QISO 5v5 xGoals model favors EDM transition speed.',
    projectedScore: { away: 3.45, home: 3.18, total: 6.63 },
    lineHistory: [
      { time: '10:00', prob: 43.2 },
      { time: '12:00', prob: 42.5 },
      { time: '14:00', prob: 42.0 },
      { time: '16:00', prob: 41.6 },
      { time: '18:00', prob: 41.8 }
    ],
    drivers: [
      { label: '5v5 High-Danger Corsi Differential', impact: '+2.9%', positive: true },
      { label: 'Confirmed Starting Goaltender GSAx', impact: '+2.2%', positive: true },
      { label: 'Power Play Net Efficiency Edge', impact: '+1.4%', positive: true },
      { label: 'Travel Fatigue Index', impact: '-1.1%', positive: false }
    ]
  },
  {
    id: 'mlb-lad-nyy',
    sport: 'MLB',
    time: '7:05 PM EST',
    away: 'Los Angeles Dodgers',
    home: 'New York Yankees',
    pickSide: 'Under 8.5 Runs',
    americanOdds: -105,
    marketNoVigProb: 0.495,
    qisoWinProb: 0.546,
    confidence: 86,
    alertType: 'weather',
    alertText: '14 mph wind blowing in from LF + Umpire strike zone +1.4% pitcher bias.',
    projectedScore: { away: 3.82, home: 3.64, total: 7.46 },
    lineHistory: [
      { time: '08:00', prob: 47.2 },
      { time: '11:00', prob: 48.0 },
      { time: '13:30', prob: 48.9 },
      { time: '15:45', prob: 49.4 },
      { time: '17:30', prob: 49.5 }
    ],
    drivers: [
      { label: 'Bullpen High-Leverage Availability', impact: '+2.5%', positive: true },
      { label: 'Weather / Air Density Run Suppression', impact: '+1.9%', positive: true },
      { label: 'Starting Pitcher Stuff+ vs Lineup', impact: '+1.5%', positive: true },
      { label: 'Recent Hard-Hit Ball Rate', impact: '-0.8%', positive: false }
    ]
  },
  {
    id: 'nba-okc-min',
    sport: 'NBA',
    time: '9:30 PM EST',
    away: 'Oklahoma City Thunder',
    home: 'Minnesota Timberwolves',
    pickSide: 'OKC Thunder -3.0',
    americanOdds: -110,
    marketNoVigProb: 0.500,
    qisoWinProb: 0.549,
    confidence: 81,
    alertType: 'value',
    alertText: 'Turnover creation mismatch: OKC #1 vs MIN #24 in live-ball turnover rate.',
    projectedScore: { away: 112.6, home: 107.1, total: 219.7 },
    lineHistory: [
      { time: '09:00', prob: 49.0 },
      { time: '12:00', prob: 49.5 },
      { time: '15:00', prob: 50.1 },
      { time: '17:00', prob: 49.8 },
      { time: '19:00', prob: 50.0 }
    ],
    drivers: [
      { label: 'Live-Ball Turnover Conversion Delta', impact: '+3.2%', positive: true },
      { label: 'Half-Court Offensive Efficiency', impact: '+1.8%', positive: true },
      { label: 'Rebounding Rate Disadvantage', impact: '-1.3%', positive: false },
      { label: 'Foul Rate / Free Throw Differential', impact: '+1.2%', positive: true }
    ]
  },
  {
    id: 'nfl-sf-det',
    sport: 'NFL',
    time: '8:20 PM EST',
    away: 'San Francisco 49ers',
    home: 'Detroit Lions',
    pickSide: 'Detroit Lions -3.0',
    americanOdds: -112,
    marketNoVigProb: 0.504,
    qisoWinProb: 0.489,
    confidence: 64,
    alertType: 'warning',
    alertText: 'Negative EV (-1.5%): Market overadjusted to public narrative. Pass recommended.',
    projectedScore: { away: 25.4, home: 27.9, total: 53.3 },
    lineHistory: [
      { time: 'Tue', prob: 52.1 },
      { time: 'Wed', prob: 51.4 },
      { time: 'Thu', prob: 50.9 },
      { time: 'Fri', prob: 50.6 },
      { time: 'Sat', prob: 50.4 }
    ],
    drivers: [
      { label: 'Market Vig & Public Inflation Penalty', impact: '-2.8%', positive: false },
      { label: 'Play-Action Explosive Play Rate', impact: '+1.9%', positive: true },
      { label: 'Secondary Injury Coverage Gap', impact: '-1.4%', positive: false },
      { label: '4th Down Aggressiveness Edge', impact: '+0.8%', positive: true }
    ]
  }
];

export const MOCK_CALIBRATION_BINS = [
  { bin: '10%', predicted: 0.10, observed: 0.094, sampleSize: 312 },
  { bin: '20%', predicted: 0.20, observed: 0.208, sampleSize: 418 },
  { bin: '30%', predicted: 0.30, observed: 0.292, sampleSize: 520 },
  { bin: '40%', predicted: 0.40, observed: 0.406, sampleSize: 645 },
  { bin: '50%', predicted: 0.50, observed: 0.498, sampleSize: 710 },
  { bin: '60%', predicted: 0.60, observed: 0.611, sampleSize: 625 },
  { bin: '70%', predicted: 0.70, observed: 0.695, sampleSize: 480 },
  { bin: '80%', predicted: 0.80, observed: 0.807, sampleSize: 340 },
  { bin: '90%', predicted: 0.90, observed: 0.892, sampleSize: 230 }
];

export const MOCK_ROI_HISTORY = [
  { month: 'Jan', units: 12.4, bets: 340 },
  { month: 'Feb', units: 28.9, bets: 690 },
  { month: 'Mar', units: 41.2, bets: 1120 },
  { month: 'Apr', units: 36.8, bets: 1510 },
  { month: 'May', units: 58.5, bets: 1940 },
  { month: 'Jun', units: 74.1, bets: 2310 },
  { month: 'Jul', units: 89.6, bets: 2680 },
  { month: 'Aug', units: 102.3, bets: 3050 },
  { month: 'Sep', units: 126.8, bets: 3490 },
  { month: 'Oct', units: 148.4, bets: 3890 },
  { month: 'Nov', units: 171.2, bets: 4280 }
];

export const MOCK_ARCHITECTURE_NODES = [
  {
    id: 'input',
    step: '01',
    title: 'SPORTS DATA INPUT',
    subtitle: 'Multi-Source Ingestion & Normalization',
    accent: 'cyan',
    icon: 'Database',
    summary: 'Real-time streaming ingestion across 14+ sportsbooks, optical player tracking feeds, official injury reports, and 15-year historical play-by-play archives.',
    submodules: [
      { name: 'Real-Time Odds Feeds', detail: 'Sub-second WebSocket tick capture from Pinnacle, Circa, Bookmaker, and retail books.' },
      { name: 'Play-by-Play & Tracking', detail: 'Possession-level EPA, xG, pitch velocity, and shot quality telemetry.' },
      { name: 'Injury & Lineup Parsers', detail: 'Automated NLP scraping of beat writers, official status reports, and starting confirmations.' },
      { name: 'Historical Warehousing', detail: 'Point-in-time accurate feature store preventing look-ahead bias.' }
    ],
    schemaSnippet: `{
  "event_id": "nba_20261128_bos_den",
  "timestamp_utc": "2026-11-28T12:58:04.210Z",
  "market_consensus": { "no_vig_home": 0.552, "no_vig_away": 0.448, "hold": 0.021 },
  "injury_delta": { "status_change": false, "war_impact": 0.00 }
}`,
    metrics: [
      { label: 'Ingestion Latency', value: '140 ms' },
      { label: 'Daily Events Parsed', value: '1.8M+' },
      { label: 'Data Completeness', value: '99.98%' }
    ]
  },
  {
    id: 'qiso',
    step: '02',
    title: 'QISO CORE INTELLIGENCE ENGINE',
    subtitle: 'Ensemble Modeling, Vig Removal & Calibration',
    accent: 'emerald',
    icon: 'Cpu',
    summary: 'The quantitative brain powering Rock City Read. Combines gradient-boosted trees, Bayesian hierarchical models, and 10,000-iteration Monte Carlo game simulations.',
    submodules: [
      { name: 'Data Processing & Feature Eng', detail: 'Opponent-adjusted rolling efficiency, travel fatigue, and rest decay curves.' },
      { name: 'Statistical Modeling', detail: 'Stacked ensemble (XGBoost + Bayesian State-Space) generating raw win distributions.' },
      { name: 'Market Analysis & De-Vigging', detail: 'Shin & Power method vig stripping to isolate true market baseline probabilities.' },
      { name: 'Probability Calibration', detail: 'Isotonic regression & Platt scaling ensuring predicted 60% events occur 60% of the time.' },
      { name: 'Risk Assessment', detail: 'Fractional Kelly sizing bounded by correlation matrices and drawdown limits.' },
      { name: 'Model Validation', detail: 'Walk-forward cross-validation optimizing strictly for Log Loss and Brier Score.' }
    ],
    schemaSnippet: `{
  "engine": "QISO-v4.2-Ensemble",
  "simulations": 10000,
  "raw_prob_away": 0.519,
  "calibrated_prob_away": 0.514,
  "expected_value": "+0.1205",
  "kelly_quarter_stake": 0.0138
}`,
    metrics: [
      { label: 'Simulations / Matchup', value: '10,000' },
      { label: 'Calibration Error (ECE)', value: '0.008' },
      { label: 'Inference Runtime', value: '38 ms' }
    ]
  },
  {
    id: 'output',
    step: '03',
    title: 'ROCK CITY READ OUTPUT',
    subtitle: 'Decision-Ready Intelligence & Dashboards',
    accent: 'cyan',
    icon: 'Layers',
    summary: 'Translates high-dimensional probability distributions into clean, transparent, actionable intelligence—stripping away emotional bias and tout hype.',
    submodules: [
      { name: 'Live Edge Slate', detail: 'Real-time EV+ surfacing ranked by edge magnitude, market liquidity, and confidence.' },
      { name: 'Matchup Decomposition', detail: 'SHAP feature attributions showing exact statistical drivers behind every projection.' },
      { name: 'Interactive Risk Simulators', detail: 'Custom bankroll sizing and Monte Carlo variance stress-testing tools.' },
      { name: 'Automated Alerts', detail: 'Instant webhook/UI notifications on steam moves and injury-induced edge spikes.' }
    ],
    schemaSnippet: `{
  "surface": "RockCityRead_UI",
  "signal": "POSITIVE_EV_TIER_1",
  "edge_pct": "+6.6%",
  "confidence_index": 92,
  "philosophy": "EVIDENCE_OVER_EMOTION"
}`,
    metrics: [
      { label: 'UI Refresh Cadence', value: 'Real-Time' },
      { label: 'Explainability Coverage', value: '100% SHAP' },
      { label: 'Edge Threshold Filter', value: '>= +2.0% EV' }
    ]
  },
  {
    id: 'feedback',
    step: '04',
    title: 'PERFORMANCE FEEDBACK LOOP',
    subtitle: 'Closing Line Value, Brier Audits & Retraining',
    accent: 'amber',
    icon: 'RefreshCw',
    summary: 'Continuous post-game verification auditing model forecasts against closing market lines and actual outcomes to prevent concept drift.',
    submodules: [
      { name: 'Outcome Verification', detail: 'Automated box-score settlement and immutable prediction ledger logging.' },
      { name: 'Closing Line Value (CLV)', detail: 'Measures whether QISO beat the sharpest closing market price prior to kickoff.' },
      { name: 'Proper Scoring Rules', detail: 'Tracks Brier Score and Log Loss rather than vanity win/loss records.' },
      { name: 'Automated Model Refinement', detail: 'Weekly hyperparameter tuning and feature weight recalibration.' }
    ],
    schemaSnippet: `{
  "audit_window": "trailing_4280_predictions",
  "brier_score": 0.184,
  "log_loss": 0.542,
  "avg_clv_beat": "+2.4%",
  "status": "CALIBRATION_OPTIMAL"
}`,
    metrics: [
      { label: 'Verified Predictions', value: '4,280' },
      { label: 'Brier Score', value: '0.184' },
      { label: 'Positive CLV Rate', value: '68.4%' }
    ]
  }
];
