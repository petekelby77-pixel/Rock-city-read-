// Refreshes src/data/research.json from the QISO-improve backtest files (needs python3 + numpy + pandas).
// Never fails the build: without Python or the source repo the committed research.json is kept.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build_research.py');
for (const py of ['python3', 'python']) {
  const r = spawnSync(py, [script], { stdio: 'inherit' });
  if (r.error) continue;                       // interpreter not installed: try the next one
  if (r.status !== 0) console.warn(`research.json not refreshed (${py} exited ${r.status}); keeping the committed copy`);
  process.exit(0);
}
console.warn('research.json not refreshed (no python3/python found); keeping the committed copy');
