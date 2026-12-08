/**
 * Phase 4 (similarity tab): loader and shared drawing helpers for the PCA and t-SNE charts.
 * Data: data/dimred.json, built by scripts/build_dimred.py from data/processed/pk_city_monthly_clean.csv
 * (the same code the notebook notebooks/04_pca_tsne.ipynb runs). Nothing is computed or simulated in the browser
 * except medians for label placement.
 */
import { callout } from '../ui.js';

let dataP = null;
export function loadDimred() {
  dataP ||= fetch('./data/dimred.json').then((r) => {
    if (!r.ok) throw new Error(`dimred.json: HTTP ${r.status}`);
    return r.json();
  }).catch((e) => { dataP = null; throw e; });
  return dataP;
}

/**
 * Run draw(data) once dimred.json is loaded; shows a loading line meanwhile and an error callout on failure.
 * Returns a cleanup function (safe to call before the data arrives).
 */
export function withDimred(el, ctx, start) {
  let stop = null, dead = false;
  el.innerHTML = '<div class="loading-row"><span class="orbit" aria-hidden="true"></span><span role="status">Loading PCA and t-SNE results…</span></div>';
  loadDimred().then((data) => { if (!dead) stop = start(data); }).catch((e) => {
    console.error(e);
    if (!dead) el.innerHTML = callout('<p>The PCA and t-SNE results (data/dimred.json) could not be loaded. Run <code>python scripts/build_dimred.py</code> and reload.</p>', 'error');
  });
  return () => { dead = true; stop?.(); };
}

/** Group index (fixed order = legend order = colour slot) and the matching d3 symbol. */
export const groupIndex = (data, id) => data.meta.groups.findIndex((g) => g.id === id);
export const GROUP_SHAPE_NAMES = ['circle', 'square', 'triangle'];
export const groupSymbols = (d3) => [d3.symbolCircle, d3.symbolSquare, d3.symbolTriangle];

export const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = (s.length - 1) / 2; return (s[Math.floor(h)] + s[Math.ceil(h)]) / 2; };

/**
 * Direct city labels at each city's median position, nudged down when two labels would overlap
 * (e.g. Islamabad and Peshawar sit on top of each other in t-SNE).
 */
export function cityLabels(g, pts, px, py, { w = 78, h = 15 } = {}) {
  const byCity = new Map();
  pts.forEach((p) => { if (!byCity.has(p.cityName)) byCity.set(p.cityName, []); byCity.get(p.cityName).push(p); });
  const placed = [];
  const labels = [...byCity].map(([name, ps]) => ({ name, x: median(ps.map(px)), y: median(ps.map(py)) })).sort((a, b) => a.y - b.y);
  for (const l of labels) {
    while (placed.some((q) => Math.abs(q.x - l.x) < w && Math.abs(q.y - l.y) < h)) l.y += h;
    placed.push(l);
  }
  const sel = g.append('g').attr('class', 'lab-city-labels').attr('aria-hidden', 'true').selectAll('text').data(placed).join('text')
    .attr('x', (d) => d.x).attr('y', (d) => d.y).attr('dy', '0.35em').attr('text-anchor', 'middle').text((d) => d.name);
  sel.clone(true).lower().attr('class', 'lab-halo');
  return sel;
}

/** Group legend entries (colour + shape) for kit.legend. */
export const groupLegendItems = (data, c) => data.meta.groups.map((g, i) => ({
  id: g.id, label: `${g.name}: ${g.cities.join(', ')}`, color: c.group[i], mark: GROUP_SHAPE_NAMES[i],
}));

/** Tooltip rows for one city-year: annual means + its 3 nearest city-years in the full 48-D space. */
export function pointTip(data, d, extra = []) {
  const v = Object.fromEntries(data.meta.vars.map((x) => [x.id, x]));
  const f = (x, dg) => x.toLocaleString('en-US', { minimumFractionDigits: dg, maximumFractionDigits: dg });
  const nn = d.nn.map((j) => data.points[j]).map((q) => `${q.cityName} ${q.year}`).join(', ');
  return {
    title: `${d.cityName} · ${d.year}`,
    rows: [...extra,
      { value: f(d.annual.pm25, 1), label: `PM2.5, yearly mean (${v.pm25.unit})` },
      { value: f(d.annual.aod, 2), label: 'AOD, yearly mean' },
      { value: f(d.annual.rain_mm, 0), label: `Rainfall, monthly mean (${v.rain_mm.unit})` },
      { value: f(d.annual.no2, 2), label: `NO₂, yearly mean (${v.no2.unit})` }],
    foot: `Most similar in all 48 dimensions: ${nn}`,
  };
}
