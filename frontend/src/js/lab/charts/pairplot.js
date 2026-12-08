/**
 * Pair plot (scatter-plot matrix) of the four variables for the focus city, one dot per month.
 * Diagonal: histogram of each variable. Off-diagonal: scatter, coloured AND shaped by season.
 * Linked brushing: drag a box in any panel and the same months light up in every panel.
 * Course topic: multivariate analysis, linked views.
 */
import { registerChart } from '../registry.js';
import { SEASONS, pearson } from '../data.js';
import { MONTHS } from '../compare.js';

const SHORT = { pm25: 'PM2.5', aod: 'AOD', rain_mm: 'Rain', no2: 'NO₂' };

registerChart({
  id: 'pairplot',
  group: 'multivariate',
  order: 20,
  wide: true,
  title: 'How does every variable relate to every other?',
  question: 'Pair plot of the four variables for the focus city, 240 months, coloured by season. Drag a box in any panel to highlight those months everywhere.',
  uses: ['city'],
  render(el, { d3, kit, rows, vars, state, regionOf, setNote, setTable, opts }) {
    opts.replaceChildren();
    const city = regionOf(state.city), ids = vars.map((v) => v.id);
    const short = (id) => SHORT[id] || id;
    const pts = rows.filter((d) => d.city === city.id && ids.every((v) => Number.isFinite(d[v])))
      .map((d) => ({ ...Object.fromEntries(vars.map((v) => [v.id, d[v.id] / kit.scaleOf(v)])), si: SEASONS.findIndex((s) => s.id === d.season), date: d.date, year: d.year, month: d.month }));
    let selected = null;   // Set of dates, or null for "no brush"

    const summarise = () => {
      const sel = selected ? pts.filter((p) => selected.has(p.date)) : pts;
      const bySeason = SEASONS.map((s, i) => ({ s, n: sel.filter((p) => p.si === i).length }));
      setNote(selected
        ? `<p><strong>${sel.length} of ${pts.length} months selected</strong> in ${city.name}: ${bySeason.filter((b) => b.n).map((b) => `${b.n} ${b.s.name}`).join(', ') || 'none'}. Mean PM2.5 of the selection ${kit.fmt(d3.mean(sel, (p) => p.pm25))} vs ${kit.fmt(d3.mean(pts, (p) => p.pm25))} overall. Double-click a panel or drag an empty box to clear.</p>`
        : (() => {
          const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => ({ a, b, r: pearson(pts.map((p) => p[a]), pts.map((p) => p[b])).r }))).sort((x, y) => Math.abs(y.r) - Math.abs(x.r));
          const top = [...pts].sort((x, y) => y.pm25 - x.pm25).slice(0, 24), seasonTop = SEASONS.map((s, i) => ({ s, n: top.filter((p) => p.si === i).length })).sort((x, y) => y.n - x.n)[0];
          return `<p>${city.name}, 240 months. Read across a row: that variable is on the y-axis of every panel in it. The tightest pair is ${short(pairs[0].a)}–${short(pairs[0].b)} (r = ${kit.fmtR(pairs[0].r)}), the loosest ${short(pairs.at(-1).a)}–${short(pairs.at(-1).b)} (r = ${kit.fmtR(pairs.at(-1).r)}). Of the 24 worst PM2.5 months, ${seasonTop.n} fall in ${seasonTop.s.name}: brush the top of the PM2.5 row to see where they sit in the other panels.</p>`;
        })());
      setTable({ caption: `Pearson r between each pair, ${city.name}${selected ? ` (${sel.length} selected months)` : ' (all 240 months)'}`,
        columns: [{ key: 'a', label: '' }, ...ids.map((b) => ({ key: b, label: short(b), num: 1 }))],
        rows: ids.map((a) => ({ a: short(a), ...Object.fromEntries(ids.map((b) => [b, a === b ? '1' : kit.fmtR(pearson(sel.map((p) => p[a]), sel.map((p) => p[b])).r)])) })) });
    };

    const draw = (width) => {
      const c = kit.colors(), sym = kit.seasonSymbols(d3), k = ids.length;
      const lab = 44, gap = 10, cell = Math.max(90, Math.min(190, Math.floor((width - lab - 8 - gap * (k - 1)) / k)));
      const size = lab + k * cell + (k - 1) * gap;
      const { svg } = kit.frame(d3, el, { width: size + 8, height: size + 8, margin: { t: 0, r: 0, b: 0, l: 0 }, label: `Pair plot of ${ids.map(short).join(', ')} for ${city.name}` });
      const scale = Object.fromEntries(ids.map((v) => [v, d3.extent(pts, (p) => p[v])]));
      const sx = (v) => d3.scaleLinear().domain(scale[v]).nice().range([4, cell - 4]);
      const sy = (v) => d3.scaleLinear().domain(scale[v]).nice().range([cell - 4, 4]);
      const dots = [];

      ids.forEach((a, i) => ids.forEach((b, j) => {
        const ox = lab + j * (cell + gap), oy = i * (cell + gap);
        const g = svg.append('g').attr('transform', `translate(${ox},${oy})`);
        g.append('rect').attr('width', cell).attr('height', cell).attr('fill', 'none').attr('stroke', c.grid);
        if (j === 0) svg.append('text').attr('class', 'lab-panel-title').attr('text-anchor', 'middle').attr('transform', `translate(${lab - 14},${oy + cell / 2}) rotate(-90)`).text(short(a));
        if (i === k - 1) svg.append('text').attr('class', 'lab-panel-title').attr('text-anchor', 'middle').attr('x', ox + cell / 2).attr('y', oy + cell + 18).text(short(b));
        if (a === b) {
          const x = sx(a), bins = d3.bin().domain(x.domain()).thresholds(x.ticks(14))(pts.map((p) => p[a]));
          const y = d3.scaleLinear().domain([0, d3.max(bins, (d) => d.length)]).range([cell - 4, 22]);
          g.append('g').selectAll('rect').data(bins).join('rect').attr('x', (d) => x(d.x0) + 1).attr('width', (d) => Math.max(1, x(d.x1) - x(d.x0) - 2))
            .attr('y', (d) => y(d.length)).attr('height', (d) => cell - 4 - y(d.length)).attr('rx', 1.5).attr('fill', c.series).attr('fill-opacity', 0.75);
          g.append('text').attr('class', 'lab-cell-label').attr('x', 6).attr('y', 14).text(`${short(a)} · range ${kit.fmt(scale[a][0])}–${kit.fmt(scale[a][1])}`);
          return;
        }
        const x = sx(b), y = sy(a);
        const d = g.append('g').selectAll('path').data(pts).join('path')
          .attr('transform', (p) => `translate(${x(p[b])},${y(p[a])})`).attr('d', (p) => d3.symbol(sym[p.si], cell < 120 ? 12 : 20)())
          .attr('stroke', c.surface).attr('stroke-width', 0.6);
        dots.push(d);
        const r = pearson(pts.map((p) => p[b]), pts.map((p) => p[a])).r;
        g.append('text').attr('class', 'lab-cell-label').attr('x', cell - 6).attr('y', 14).attr('text-anchor', 'end').text(`r ${kit.fmtR(r)}`);
        // brush: highlight the months inside the box in every panel
        const brush = d3.brush().extent([[0, 0], [cell, cell]])
          .on('start', (e) => { if (e.sourceEvent) svg.selectAll('.lab-brush').filter(function () { return this !== g.select('.lab-brush').node(); }).call(brush.move, null); })
          .on('brush end', (e) => {
            if (!e.selection) { if (e.sourceEvent) { selected = null; paint(); summarise(); } return; }
            const [[x0, y0], [x1, y1]] = e.selection;
            selected = new Set(pts.filter((p) => x(p[b]) >= x0 && x(p[b]) <= x1 && y(p[a]) >= y0 && y(p[a]) <= y1).map((p) => p.date));
            paint(); if (e.type === 'end') summarise();
          });
        const bg = g.append('g').attr('class', 'lab-brush').call(brush);
        bg.on('dblclick', () => { bg.call(brush.move, null); selected = null; paint(); summarise(); });
        // nearest-dot tooltip on hover (the brush overlay receives the pointer)
        const del = d3.Delaunay.from(pts, (p) => x(p[b]), (p) => y(p[a]));
        bg.select('.overlay').on('pointermove.tip', (e) => {
          const [px, py] = d3.pointer(e), p = pts[del.find(px, py)];
          if (!p || Math.hypot(x(p[b]) - px, y(p[a]) - py) > 18) return kit.hideTip();
          kit.showTip(e, { title: `${city.name} · ${MONTHS[p.month - 1]} ${p.year}`, rows: [
            { value: kit.fmt(p[a]), label: short(a) }, { value: kit.fmt(p[b]), label: short(b) }, { value: SEASONS[p.si].name, label: 'season', color: c.season[p.si] }] });
        }).on('pointerleave.tip', kit.hideTip);
      }));

      const paint = () => dots.forEach((d) => d
        .attr('fill', (p) => (!selected || selected.has(p.date) ? c.season[p.si] : c.muted))
        .attr('fill-opacity', (p) => (!selected ? 0.8 : selected.has(p.date) ? 0.95 : 0.18)));
      paint();
      el.appendChild(kit.legend(SEASONS.map((s, i) => ({ id: s.id, label: `${s.name} (${s.span})`, color: c.season[i], mark: kit.SEASON_SHAPE_NAMES[i] })), { label: 'Seasons' }));
    };

    summarise();
    return kit.responsive(el, draw);
  },
});
