/**
 * Data Visualization Lab, Phase 3: shaping helpers for the multivariate and comparison charts.
 * Pure functions only (no DOM, no D3), so they run in Node tests too.
 * Everything is computed from the real monthly rows; nothing is simulated or interpolated.
 */
import { computeMannKendall, computeTheilSen } from '../stats.js';
import { mean, finite } from './data.js';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Calendar-year means per city: [{ city, cityName, year, n, <var>: mean, ... }], sorted by city then year. */
export function annualMeans(rows, varIds) {
  const groups = new Map();
  for (const r of rows) {
    const k = `${r.city}|${r.year}`;
    if (!groups.has(k)) groups.set(k, { city: r.city, cityName: r.cityName, year: r.year, items: [] });
    groups.get(k).items.push(r);
  }
  return [...groups.values()].map((g) => {
    const o = { city: g.city, cityName: g.cityName, year: g.year, n: g.items.length };
    for (const v of varIds) { const xs = finite(g.items.map((r) => r[v])); o[v] = xs.length ? mean(xs) : NaN; }
    return o;
  }).sort((a, b) => (a.city < b.city ? -1 : a.city > b.city ? 1 : a.year - b.year));
}

/** Mean of a variable over a set of years for one city (from annualMeans output). */
export function periodMean(annual, city, varId, years) {
  const xs = finite(annual.filter((d) => d.city === city && years.includes(d.year)).map((d) => d[varId]));
  return xs.length ? mean(xs) : NaN;
}

/**
 * Long-term trend of one city's variable, on calendar-year means (n = 20) so the
 * seasonal cycle and month-to-month autocorrelation do not inflate significance.
 * slope: Theil–Sen median slope per year (raw units); pctDecade: slope × 10 as % of the 20-year mean;
 * p, tau: Mann–Kendall test; sig: p < 0.05.
 */
export function cityTrend(annual, city, varId) {
  const pts = annual.filter((d) => d.city === city && Number.isFinite(d[varId]));
  const years = pts.map((d) => d.year), vals = pts.map((d) => d[varId]);
  const ts = computeTheilSen(years, vals, '');
  const mk = computeMannKendall(vals);
  const m = mean(vals);
  return { city, varId, n: vals.length, mean: m, slope: ts.slope_per_year, pctDecade: (ts.slope_per_year * 10 / m) * 100, p: mk.p_value, tau: mk.tau, sig: mk.p_value < 0.05 };
}

/** Year × month grid for one city: [{ year, month, value }] (raw units). */
export function monthGrid(rows, city, varId) {
  return rows.filter((r) => r.city === city).map((r) => ({ year: r.year, month: r.month, value: r[varId], date: r.date }));
}

/** Centred rolling mean over `win` points (NaN where the window is incomplete). */
export function rollingMean(values, win = 12) {
  const half = Math.floor(win / 2), out = new Array(values.length).fill(NaN);
  for (let i = 0; i < values.length; i++) {
    const lo = i - half, hi = lo + win;
    if (lo < 0 || hi > values.length) continue;
    const xs = values.slice(lo, hi);
    if (xs.every(Number.isFinite)) out[i] = mean(xs);
  }
  return out;
}

/** Greedy vertical label de-overlap: ys sorted, each at least `gap` px from the previous, then clamped into [lo, hi]. */
export function dodge(items, gap, lo = -Infinity, hi = Infinity) {
  const s = [...items].sort((a, b) => a.y - b.y);
  for (let i = 1; i < s.length; i++) if (s[i].y - s[i - 1].y < gap) s[i].y = s[i - 1].y + gap;
  const over = s.length ? s.at(-1).y - hi : 0;
  if (over > 0) { s.forEach((d) => { d.y -= over; }); for (let i = s.length - 2; i >= 0; i--) if (s[i + 1].y - s[i].y < gap) s[i].y = s[i + 1].y - gap; }
  if (s.length && s[0].y < lo) { const d0 = lo - s[0].y; s.forEach((d) => { d.y += d0; }); }
  return s;
}
