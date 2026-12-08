/**
 * Calendar heatmap: year (rows) × month (columns), one grid per city.
 * Sequential single-hue colour (dark = low, bright = high), one shared scale across all cities
 * so the same colour means the same value everywhere. Hover or focus a cell for its value.
 * Course topic: comparison, sequential colour, temporal patterns (seasonality vs long-term change).
 */
import { registerChart } from '../registry.js';
import { MONTHS, monthGrid } from '../compare.js';

const opt = { scope: 'city' };

registerChart({
  id: 'calendar',
  group: 'comparison',
  order: 40,
  wide: true,
  title: 'When in the year is the air worst, and is it shifting?',
  question: 'Calendar heatmap, year × month, for the focus city or all eight cities on one shared colour scale.',
  uses: ['var', 'city'],
  render(el, { d3, kit, rows, regions, state, varOf, regionOf, opts, setNote, setTable }) {
    const v = varOf(state.var), sc = kit.scaleOf(v), unit = kit.unitOf(v), focus = regionOf(state.city);
    opts.replaceChildren(kit.segmented('Show', [['city', focus.name], ['all', 'All 8 cities']], opt.scope, (s) => { opt.scope = s; if (lastW) draw(lastW); }));
    const grids = regions.map((r) => ({ ...r, cells: monthGrid(rows, r.id, v.id).map((d) => ({ ...d, value: d.value / sc })) }));
    const all = grids.flatMap((g) => g.cells.map((d) => d.value)).filter(Number.isFinite);
    const years = [...new Set(grids[0].cells.map((d) => d.year))].sort((a, b) => a - b);

    const fg = grids.find((g) => g.id === focus.id);
    const byMonth = MONTHS.map((m, i) => ({ m, mean: d3.mean(fg.cells.filter((d) => d.month === i + 1), (d) => d.value) }));
    const peak = [...byMonth].sort((a, b) => b.mean - a.mean)[0], low = [...byMonth].sort((a, b) => a.mean - b.mean)[0];
    const max = fg.cells.reduce((a, b) => (b.value > a.value ? b : a));
    setNote(`<p>${focus.name}, ${v.name}: on average the highest month is ${peak.m} (${kit.fmt(peak.mean)} ${unit}) and the lowest ${low.m} (${kit.fmt(low.mean)}). The single highest month on record is ${MONTHS[max.month - 1]} ${max.year} (${kit.fmt(max.value)}). Read down a column to see whether that month is getting worse over the years; read across a row for the seasonal cycle. The colour scale is shared by all cities, so a bright cell means the same value everywhere.</p>`);
    setTable({ caption: `${focus.name}, ${v.name} (${unit}): month by year`, columns: [{ key: 'year', label: 'Year' }, ...MONTHS.map((m, i) => ({ key: `m${i + 1}`, label: m, num: 1 }))],
      rows: years.map((y) => ({ year: String(y), ...Object.fromEntries(fg.cells.filter((d) => d.year === y).map((d) => [`m${d.month}`, kit.fmt(d.value)])) })) });

    let lastW = 0;
    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), list = opt.scope === 'all' ? grids : [fg];
      const multi = list.length > 1, cols = multi ? (width >= 980 ? 4 : width >= 500 ? 2 : 1) : 1, gap = 22, lab = 40, top = 18, titleH = multi ? 20 : 0;
      const pw = multi ? (width - gap * (cols - 1)) / cols : Math.min(width, 640);
      const cw = (pw - lab) / 12, ch = multi ? Math.max(7, Math.min(12, cw * 0.55)) : Math.max(12, Math.min(20, cw * 0.5));
      const ph = titleH + top + ch * years.length, nRows = Math.ceil(list.length / cols), height = nRows * ph + (nRows - 1) * gap + 4;
      const { svg } = kit.frame(d3, el, { width: multi ? width : pw, height, margin: { t: 0, r: 0, b: 0, l: 0 }, label: `Calendar heatmap of ${v.name}, year by month` });
      // sequential ramp: six validated steps of one hue, interpolated in Lab over the shared extent
      const ext = d3.extent(all), stops = c.seq.map((_, i) => ext[0] + ((ext[1] - ext[0]) * i) / (c.seq.length - 1));
      const color = d3.scaleLinear().domain(stops).range(c.seq).interpolate(d3.interpolateLab).clamp(true);
      list.forEach((gr, k) => {
        const ox = multi ? (k % cols) * (pw + gap) : 0, oy = Math.floor(k / cols) * (ph + gap);
        if (multi) svg.append('text').attr('class', 'lab-panel-title' + (gr.id === focus.id ? ' is-focus' : '')).attr('x', ox + lab).attr('y', oy + 13).text(gr.name);
        const g = svg.append('g').attr('transform', `translate(${ox},${oy + titleH})`);
        MONTHS.forEach((m, i) => { if (!multi || i % 3 === 0) g.append('text').attr('class', 'lab-cell-label').attr('x', lab + i * cw + cw / 2).attr('y', 12).attr('text-anchor', 'middle').text(multi ? m[0] + m.slice(1, 3) : m); });
        years.forEach((y, i) => { if (!multi || i % 5 === 0 || i === years.length - 1) g.append('text').attr('class', 'lab-cell-label').attr('x', lab - 6).attr('y', top + i * ch + ch / 2 + 3.5).attr('text-anchor', 'end').text(y); });
        g.append('g').selectAll('rect').data(gr.cells).join('rect')
          .attr('x', (d) => lab + (d.month - 1) * cw + 1).attr('y', (d) => top + years.indexOf(d.year) * ch + 1)
          .attr('width', Math.max(1, cw - 2)).attr('height', Math.max(1, ch - 2)).attr('rx', multi ? 1 : 2)
          .attr('fill', (d) => (Number.isFinite(d.value) ? color(d.value) : 'none')).attr('stroke', (d) => (Number.isFinite(d.value) ? 'none' : c.axis));
        const hit = g.append('rect').attr('class', 'lab-hit').attr('x', lab).attr('y', top).attr('width', cw * 12).attr('height', ch * years.length);
        if (!multi) hit.attr('tabindex', 0).attr('role', 'img').attr('aria-label', `${gr.name} heatmap; use the table below for exact values`);
        hit.on('pointermove', (e) => {
          const [px, py] = d3.pointer(e, g.node()), mi = Math.floor((px - lab) / cw), yi = Math.floor((py - top) / ch);
          const d = gr.cells.find((q) => q.month === mi + 1 && q.year === years[yi]); if (!d) return kit.hideTip();
          kit.showTip(e, { title: `${gr.name} · ${MONTHS[d.month - 1]} ${d.year}`, rows: [{ value: kit.fmt(d.value), label: `${v.name} (${unit})` },
            { value: kit.fmt(d.value - d3.mean(gr.cells.filter((q) => q.month === d.month), (q) => q.value)), label: `vs this city's ${MONTHS[d.month - 1]} average`, dim: true }] });
        }).on('pointerleave', kit.hideTip);
      });
      // sequential legend: gradient bar with min / max
      const lg = document.createElement('div'); lg.className = 'lab-seq-legend';
      lg.innerHTML = `<span class="num">${kit.fmt(ext[0])}</span><i aria-hidden="true"></i><span class="num">${kit.fmt(ext[1])}</span><small></small>`;
      lg.querySelector('i').style.background = `linear-gradient(90deg, ${c.seq.join(', ')})`;
      lg.querySelector('small').textContent = `${v.name} (${unit}), same scale for all cities: brighter = higher`;
      el.appendChild(lg);
    };
    return kit.responsive(el, draw);
  },
});
