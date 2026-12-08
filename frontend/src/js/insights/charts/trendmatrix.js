/**
 * Trend matrix: cities × variables. Cell colour = Theil–Sen slope as % of the 20-year mean per decade
 * (diverging: blue falling, grey flat, red rising). A dot marks a Mann–Kendall trend with p < 0.05.
 * Trends are fitted on the 20 calendar-year means, so the seasonal cycle and month-to-month
 * autocorrelation do not inflate significance (testing 240 correlated months would).
 */
import { registerChart } from '../registry.js';
import { annualMeans, cityTrend } from '../compare.js';

const SHORT = { pm25: 'PM2.5', aod: 'AOD', rain_mm: 'Rain', no2: 'NO₂' };

registerChart({
  id: 'trendmatrix',
  title: 'Where is each variable rising or falling?',
  question: 'Trend matrix: colour is the Theil–Sen slope (% of the city mean per decade); a dot marks a Mann–Kendall trend at p < 0.05.',
  uses: ['city'],
  render(el, { d3, kit, rows, vars, regions, state, regionOf, opts, setNote, setTable, pick }) {
    opts.replaceChildren();
    const ids = vars.map((v) => v.id), focus = regionOf(state.city), short = (id) => SHORT[id] || id;
    const annual = annualMeans(rows, ids);
    const cells = regions.flatMap((r) => ids.map((v) => ({ ...cityTrend(annual, r.id, v), name: r.name })));
    const sig = cells.filter((d) => d.sig), up = sig.filter((d) => d.slope > 0).length;
    const strongest = [...sig].sort((a, b) => Math.abs(b.pctDecade) - Math.abs(a.pctDecade))[0];
    setNote(`<p>${sig.length} of ${cells.length} city–variable trends are significant at p < 0.05 (${up} rising, ${sig.length - up} falling).${strongest ? ` The steepest significant one is ${short(strongest.varId)} in ${strongest.name}, ${strongest.pctDecade >= 0 ? '+' : '−'}${kit.fmt(Math.abs(strongest.pctDecade), 1)}% per decade.` : ''} With ${cells.length} tests, about ${Math.round(cells.length * 0.05)} could pass by chance alone, so trust patterns shared by several cities over a single dot. Red and blue only mean up and down: more rain is not “worse”.</p>`);
    setTable({ caption: 'Theil–Sen slope on yearly means (n = 20 years); Mann–Kendall p-value', columns: [{ key: 'city', label: 'City' }, ...ids.flatMap((v) => [{ key: `${v}-pc`, label: `${short(v)} %/decade`, num: 1 }, { key: `${v}-p`, label: `${short(v)} p`, num: 1 }])],
      rows: regions.map((r) => ({ city: r.name, ...Object.fromEntries(cells.filter((d) => d.city === r.id).flatMap((d) => [[`${d.varId}-pc`, (d.pctDecade >= 0 ? '+' : '−') + kit.fmt(Math.abs(d.pctDecade), 1)], [`${d.varId}-p`, d.p < 0.001 ? '<0.001' : kit.fmt(d.p, 3)]])) })) });

    const draw = (width) => {
      const c = kit.colors(), lab = 92, top = 26;
      const cw = Math.max(58, Math.min(110, Math.floor((width - lab) / ids.length))), ch = 34;
      const W = lab + cw * ids.length, H = top + ch * regions.length + 4;
      const { svg } = kit.frame(d3, el, { width: W, height: H, margin: { t: 0, r: 0, b: 0, l: 0 }, label: 'Trend matrix of cities by variables' });
      const lim = Math.max(5, Math.ceil(d3.max(cells, (d) => Math.abs(d.pctDecade)) / 5) * 5);
      const color = d3.scaleLinear().domain([-lim, 0, lim]).range([c.divNeg, c.divMid, c.divPos]).interpolate(d3.interpolateLab).clamp(true);
      ids.forEach((v, j) => svg.append('text').attr('class', 'viz-cell-label').attr('x', lab + j * cw + cw / 2).attr('y', 16).attr('text-anchor', 'middle').text(short(v)));
      regions.forEach((r, i) => svg.append('text').attr('class', r.id === focus.id ? 'viz-direct' : 'viz-cell-label').attr('x', lab - 8).attr('y', top + i * ch + ch / 2 + 4).attr('text-anchor', 'end').text(r.name));
      const g = svg.append('g').selectAll('g').data(cells).join('g')
        .attr('transform', (d) => `translate(${lab + ids.indexOf(d.varId) * cw},${top + regions.findIndex((r) => r.id === d.city) * ch})`);
      g.append('rect').attr('x', 1).attr('y', 1).attr('width', cw - 2).attr('height', ch - 2).attr('rx', 3).attr('fill', (d) => color(d.pctDecade))
        .attr('stroke', (d) => (d.city === focus.id ? c.text : 'none')).attr('stroke-width', 1.5);
      g.append('text').attr('class', 'viz-cell-value').attr('x', cw / 2 + (cw > 70 ? 4 : 6)).attr('y', ch / 2 + 4).attr('text-anchor', 'middle').attr('fill', c.text)
        .text((d) => `${d.pctDecade >= 0 ? '+' : '−'}${kit.fmt(Math.abs(d.pctDecade), Math.abs(d.pctDecade) >= 10 ? 0 : 1)}%`);
      g.filter((d) => d.sig).append('circle').attr('cx', 10).attr('cy', ch / 2).attr('r', 4).attr('fill', c.text).attr('stroke', c.surface).attr('stroke-width', 1.5);
      g.append('rect').attr('class', 'viz-hit').attr('width', cw).attr('height', ch).attr('tabindex', 0).attr('role', 'img')
        .attr('aria-label', (d) => `${d.name}, ${short(d.varId)}: ${kit.fmt(d.pctDecade, 1)}% per decade, p ${kit.fmt(d.p, 3)}${d.sig ? ', significant' : ''}`)
        .on('pointerenter pointermove', (e, d) => tip(e, d)).on('pointerleave blur', kit.hideTip).on('focus', function (e, d) { tip(kit.focusPoint(this), d); });
      if (pick) kit.pickable(g.select('.viz-hit'), (d) => pick({ var: d.varId, city: d.city }));
      const tip = (pt, d) => {
        const v = vars.find((x) => x.id === d.varId);
        kit.showTip(pt, { title: `${d.name} · ${v.name}`, rows: [
          { value: `${d.pctDecade >= 0 ? '+' : '−'}${kit.fmt(Math.abs(d.pctDecade), 1)}%`, label: 'per decade, of the 20-year mean' },
          { value: kit.fmtV(d.slope * 10, v, 3), label: `${kit.unitOf(v) || 'units'} per decade` },
          { value: d.p < 0.001 ? '< 0.001' : kit.fmt(d.p, 3), label: 'Mann–Kendall p' }, { value: kit.fmtR(d.tau), label: 'Kendall τ' }],
        foot: `${d.sig ? 'Significant at p < 0.05 (dot)' : 'Not significant: could be noise'}${pick ? '. Click to open this series.' : ''}` });
      };
      const lg = document.createElement('div'); lg.className = 'viz-div-legend';
      lg.innerHTML = `<span class="num">−${lim}%</span><i aria-hidden="true"></i><span class="num">0</span><i aria-hidden="true"></i><span class="num">+${lim}%</span><small>falling · flat · rising, per decade</small>`;
      lg.querySelectorAll('i')[0].style.background = `linear-gradient(90deg, ${color(-lim)}, ${color(0)})`;
      lg.querySelectorAll('i')[1].style.background = `linear-gradient(90deg, ${color(0)}, ${color(lim)})`;
      const dotKey = document.createElement('p'); dotKey.className = 'viz-legend-note';
      dotKey.innerHTML = `<i class="viz-key viz-key-circle" style="--c:${c.text}" aria-hidden="true"></i> Mann–Kendall trend significant at p < 0.05 (yearly means, n = 20)`;
      el.append(lg, dotKey);
    };
    return kit.responsive(el, draw);
  },
});
