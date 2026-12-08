/**
 * Insight charts: mount D3 charts inside the regular pages (Trends, Compare, Pollution).
 *
 *   initInsights({ series, vars, regions })          once, after the data has loaded
 *   const ctl = mountInsights(host, cards, state)    host is an empty element; state = { var, city }
 *     options: { onPick({ var, city }) } lets charts that support it (trend matrix, slopegraph) act as links
 *   ctl.update({ var, city })                        redraw only the charts that use what changed
 *   teardownInsights()                               on every route change
 *
 * cards: [{ id, title, lead, wide }] or { details: 'Summary text', cards: [...] } for charts that
 * belong behind a "how it works" disclosure. Every card gets the chart, its options, a takeaway written
 * from the data by the chart itself, and a table twin ("Show the numbers").
 */
import { chartById } from './registry.js';
import { tidyRows } from './data.js';
import * as kit from './kit.js';
import './charts/index.js';
import { esc } from '../util.js';
import { callout } from '../ui.js';

let DATA = null, rows = null;
let cleanups = [];

export function initInsights(data) { DATA = data; rows = null; }

export function teardownInsights() {
  cleanups.forEach((f) => { try { f?.(); } catch { /* ignore */ } });
  cleanups = []; kit.hideTip();
}

const cardHtml = (c) => {
  const def = chartById(c.id); if (!def) return '';
  const wide = c.wide ?? def.wide;
  return `<article class="card viz-card${wide ? ' is-wide' : ''}" id="insight-${esc(c.id)}" aria-labelledby="insight-${esc(c.id)}-t">
    <header class="viz-card-head"><h3 class="viz-card-title" id="insight-${esc(c.id)}-t">${esc(c.title || def.title)}</h3>${c.lead !== '' ? `<p class="viz-q">${esc(c.lead || def.question)}</p>` : ''}</header>
    <div class="viz-opts"></div>
    <div class="viz-chart"></div>
    <div class="viz-note" aria-live="polite"></div>
    <details class="viz-table"><summary>Show the numbers</summary><div class="table-wrap"><div class="scroll-x" data-scroller></div></div></details>
  </article>`;
};

export function mountInsights(host, cards, initial, { onPick } = {}) {
  const state = { ...initial };
  const flat = cards.flatMap((c) => (c.details ? c.cards : [c])).filter((c) => chartById(c.id));
  host.innerHTML = `<div class="viz-cards">${cards.map((c) => (c.details
    ? `<details class="viz-more is-wide"><summary>${esc(c.details)}</summary><div class="viz-cards">${c.cards.map(cardHtml).join('')}</div></details>`
    : cardHtml(c))).join('')}</div>`;
  flat.forEach((c) => { host.querySelector(`#insight-${c.id} .viz-chart`).innerHTML = '<div class="loading-row"><span class="orbit" aria-hidden="true"></span><span role="status">Loading chart…</span></div>'; });

  let d3 = null, dead = false;
  const drawOne = (c) => {
    const def = chartById(c.id), card = host.querySelector(`#insight-${c.id}`); if (!card) return;
    const el = card.querySelector('.viz-chart'), opts = card.querySelector('.viz-opts');
    el._cleanup?.();
    const varOf = (id) => DATA.vars.find((v) => v.id === id) || DATA.vars[0];
    const regionOf = (id) => DATA.regions.find((r) => r.id === id) || DATA.regions[0];
    const ctx = {
      d3, kit, rows, vars: DATA.vars, regions: DATA.regions, state: { ...state }, varOf, regionOf, opts, pick: onPick,
      setNote: (html) => { card.querySelector('.viz-note').innerHTML = html || ''; },
      setTable: (t) => renderTable(card.querySelector('.viz-table .scroll-x'), t),
    };
    try { el._cleanup = def.render(el, ctx); } catch (e) {
      console.error(`Chart ${c.id} failed`, e);
      el.innerHTML = callout('<p>This chart could not be drawn.</p>', 'error');
    }
  };
  cleanups.push(() => { dead = true; flat.forEach((c) => host.querySelector(`#insight-${c.id} .viz-chart`)?._cleanup?.()); });

  kit.loadD3().then((lib) => {
    if (dead) return;
    d3 = lib; rows ||= tidyRows(DATA.series, DATA.regions, DATA.vars.map((v) => v.id));
    flat.forEach(drawOne);
  }).catch((e) => {
    console.error(e);
    flat.forEach((c) => { const el = host.querySelector(`#insight-${c.id} .viz-chart`); if (el) el.innerHTML = callout('<p>The chart library could not be loaded. Reload the page to try again.</p>', 'error'); });
  });

  return {
    update(next) {
      const changed = Object.keys(next).filter((k) => next[k] && next[k] !== state[k]);
      if (!changed.length) return;
      Object.assign(state, next);
      if (!d3 || dead) return;
      flat.forEach((c) => { if (chartById(c.id).uses.some((u) => changed.includes(u))) drawOne(c); });
    },
  };
}

/** Table twin of every chart. t = { caption, columns: [{ key, label, num }], rows: [{...}] }. Built with textContent. */
function renderTable(host, t) {
  host.replaceChildren();
  if (!t?.rows?.length) return;
  const table = document.createElement('table');
  if (t.caption) { const c = document.createElement('caption'); c.textContent = t.caption; table.appendChild(c); }
  const thead = table.createTHead().insertRow();
  t.columns.forEach((c) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = c.label; if (c.num) th.className = 'num'; thead.appendChild(th); });
  const tb = table.createTBody();
  t.rows.forEach((r) => {
    const tr = tb.insertRow();
    t.columns.forEach((c, i) => {
      const cell = document.createElement(i === 0 ? 'th' : 'td'); if (i === 0) cell.scope = 'row';
      cell.textContent = r[c.key] ?? '—'; if (c.num) cell.className = 'num'; tr.appendChild(cell);
    });
  });
  host.appendChild(table);
}
