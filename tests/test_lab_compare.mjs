// Phase 3 Lab helpers (multivariate + comparison charts), checked against pandas/SciPy reference values
// computed on the real series (pandas groupby-mean and rolling(12, center=True), scipy.stats.theilslopes and
// kendalltau, Mann–Kendall z with continuity correction). Run: node tests/test_lab_compare.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tidyRows } from '../frontend/src/js/lab/data.js';
import { annualMeans, periodMean, cityTrend, monthGrid, rollingMean, dodge } from '../frontend/src/js/lab/compare.js';
import { GROUPS, chartsIn, registerGroup } from '../frontend/src/js/lab/registry.js';

const close = (a, b, tol = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a}`);
const series = JSON.parse(readFileSync(new URL('../frontend/data/series.json', import.meta.url)));
const regions = Object.keys(series).map((id) => ({ id, name: series[id].name }));
const VARS = ['pm25', 'aod', 'rain_mm', 'no2'];
const rows = tidyRows(series, regions, VARS);
const REF = {"lahore|pm25": {"mean2005": 54.876732833333335, "mean2024": 61.125124416666665, "slope": 0.32932125745613994, "tau": 0.23157894736842105, "p": 0.1629844132966407, "mean": 61.23411927083333, "roll12_at_6": 54.876732833333335, "roll12_at_233": 61.818472750000005}, "lahore|no2": {"mean2005": 4152332175000000.0, "mean2024": 4492042416666666.5, "slope": 26764146527777.75, "tau": 0.09473684210526316, "p": 0.5812547604118179, "mean": 5564792876666666.0, "roll12_at_6": 4152332175000000.0, "roll12_at_233": 4580638891666667.0}, "lahore|rain_mm": {"mean2005": 55.635704520833336, "mean2024": 58.78562045, "slope": 0.3907994568750004, "tau": 0.1368421052631579, "p": 0.41730416562740436, "mean": 60.171044122134575, "roll12_at_6": 55.635704520833336, "roll12_at_233": 57.87112043333334}, "quetta|pm25": {"mean2005": 24.336453000000002, "mean2024": 23.81538466666667, "slope": 0.02102157892628239, "tau": 0.052631578947368425, "p": 0.7702877264736667, "mean": 26.86809981875, "roll12_at_6": 24.336453000000002, "roll12_at_233": 23.569011083333333}, "quetta|no2": {"mean2005": 720510885000000.0, "mean2024": 896279543333333.4, "slope": 5454601840659.34, "tau": 0.631578947368421, "p": 0.00011298409011084587, "mean": 831339823333333.2, "roll12_at_6": 720510885000000.0, "roll12_at_233": 895559401666666.6}, "quetta|rain_mm": {"mean2005": 24.54644155833333, "mean2024": 33.92650135833333, "slope": 0.06608692901785682, "tau": 0.052631578947368425, "p": 0.7702877264736667, "mean": 22.101834122009585, "roll12_at_6": 24.54644155833333, "roll12_at_233": 34.06352139166666}, "karachi|pm25": {"mean2005": 41.69233616666667, "mean2024": 47.405413083333336, "slope": 0.17217600372023872, "tau": 0.19999999999999998, "p": 0.2299690777236405, "mean": 48.85816193333333, "roll12_at_6": 41.69233616666667, "roll12_at_233": 46.94768091666666}, "karachi|no2": {"mean2005": 2775884079166666.5, "mean2024": 2648451608333333.5, "slope": 24972484166666.7, "tau": 0.24210526315789474, "p": 0.14429205544010526, "mean": 3220731468125000.0, "roll12_at_6": 2775884079166666.5, "roll12_at_233": 2661611525000000.0}, "karachi|rain_mm": {"mean2005": 10.541840991666666, "mean2024": 32.172144374999995, "slope": 0.24273344079722212, "tau": 0.08421052631578947, "p": 0.6264962743469109, "mean": 24.24815750694, "roll12_at_6": 10.541840991666666, "roll12_at_233": 32.15602436333333}};

const annual = annualMeans(rows, VARS);
assert.equal(annual.length, 8 * 20, '8 cities × 20 years');
assert.ok(annual.every((d) => d.n === 12), 'every year has 12 months');

for (const [key, ref] of Object.entries(REF)) {
  const [city, v] = key.split('|');
  const tol = Math.abs(ref.mean) * 1e-9 + 1e-9;
  close(periodMean(annual, city, v, [2005]), ref.mean2005, tol, `${key} 2005 mean`);
  close(periodMean(annual, city, v, [2024]), ref.mean2024, tol, `${key} 2024 mean`);
  const t = cityTrend(annual, city, v);
  assert.equal(t.n, 20);
  close(t.mean, ref.mean, tol, `${key} 20-year mean`);
  close(t.slope, ref.slope, Math.abs(ref.slope) * 1e-9 + 1e-12, `${key} Theil–Sen slope`);
  close(t.tau, ref.tau, 1e-9, `${key} Kendall tau`);
  close(t.p, ref.p, 2e-4, `${key} Mann–Kendall p`);   // erf approximation in stats.js is good to ~1e-7; allow slack
  assert.equal(t.sig, ref.p < 0.05);
  close(t.pctDecade, (ref.slope * 10 / ref.mean) * 100, 1e-6, `${key} % per decade`);
  const vals = rows.filter((r) => r.city === city).map((r) => r[v]);
  const roll = rollingMean(vals, 12);
  close(roll[6], ref.roll12_at_6, tol, `${key} rolling mean @6`);
  close(roll[233], ref.roll12_at_233, tol, `${key} rolling mean @233`);
  assert.ok(Number.isNaN(roll[5]) && Number.isNaN(roll[235]), 'rolling mean is NaN where the window is incomplete');
}

// calendar grid: 240 cells, one per year-month
const grid = monthGrid(rows, 'lahore', 'pm25');
assert.equal(grid.length, 240);
assert.equal(new Set(grid.map((d) => `${d.year}-${d.month}`)).size, 240);

// label dodging keeps a minimum gap and stays inside bounds
const placed = dodge([{ y: 10 }, { y: 11 }, { y: 12 }, { y: 100 }], 14, 0, 120);
placed.slice(1).forEach((d, i) => assert.ok(d.y - placed[i].y >= 14 - 1e-9, 'gap kept'));
assert.ok(placed.every((d) => d.y >= 0 && d.y <= 120), 'inside bounds');

// Phase 3 tabs slot in after "Relationships"
registerGroup({ id: 'multivariate', label: 'Many variables', blurb: '' }, 'bivariate');
registerGroup({ id: 'comparison', label: 'Comparisons', blurb: '' }, 'multivariate');
assert.deepEqual(GROUPS.map((g) => g.id).slice(0, 4), ['univariate', 'bivariate', 'multivariate', 'comparison']);
assert.deepEqual(chartsIn('comparison'), []);

console.log('test_lab_compare: all checks passed');
