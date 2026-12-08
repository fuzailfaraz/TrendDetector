/**
 * Small multiples: one panel per city, the same shared y-axis in every panel, so heights compare directly.
 * Thin muted line = monthly values; bold line = 12-month centred rolling mean (the trend you can see).
 * Hover any panel: a crosshair marks the same month in all eight panels.
 * Course topic: comparison, small multiples, shared scales (honest comparison).
 */
import { registerChart } from '../registry.js';
import { rollingMean, MONTHS } from '../compare.js';
import { WHO_PM25_ANNUAL } from '../data.js';

const opt = { shared: true };

registerChart({
  id: 'multiples',
  group: 'comparison',
  order: 20,
  wide: true,
  title: 'How did each city’s record unfold over 20 years?',
  question: 'Small multiples: one panel per city on a shared y-axis, monthly values with a 12-month rolling mean.',
  uses: ['var', 'city'],
  render(el, { d3, kit, rows, regions, state, varOf, regionOf, opts, setNote, setTable }) {
    const v = varOf(state.var), sc = kit.scaleOf(v), unit = kit.unitOf(v), focus = regionOf(state.city);
    opts.replaceChildren(kit.segmented('Y-axis', [['shared', 'Shared (compare cities)'], ['free', 'Own scale per city']], opt.shared ? 'shared' : 'free', (s) => { opt.shared = s === 'shared'; if (lastW) draw(lastW); }));
    const panels = regions.map((r) => {
      const pts = rows.filter((d) => d.city === r.id).map((d) => ({ t: new Date(d.year, d.month - 1, 15), v: d[v.id] / sc, year: d.year, month: d.month }));
      const roll = rollingMean(pts.map((p) => p.v), 12);
      pts.forEach((p, i) => { p.roll = roll[i]; });
      return { ...r, pts, mean: d3.mean(pts, (p) => p.v) };
    }).sort((a, b) => b.mean - a.mean);
    const first = (p) => p.pts.find((q) => Number.isFinite(q.roll)), last = (p) => [...p.pts].reverse().find((q) => Number.isFinite(q.roll));

    const f = panels.find((p) => p.id === focus.id);
    setNote(`<p>Panels are ordered from highest to lowest 20-year mean (${panels[0].name} first). With the shared axis, height is directly comparable across panels. ${focus.name}'s rolling mean went from ${kit.fmt(first(f).roll)} to ${kit.fmt(last(f).roll)} ${unit}. Look for a step change, a steady drift or flat: the rolling mean removes the seasonal cycle, but a short trend in it is not significant on its own (see the trend matrix).${v.id === 'pm25' ? ` The dashed line is the WHO annual guideline (${WHO_PM25_ANNUAL} µg/m³).` : ''}</p>`);
    setTable({ caption: `${v.name} (${unit}): 20-year mean and rolling mean at the start and end`, columns: [{ key: 'name', label: 'City' }, { key: 'mean', label: '20-year mean', num: 1 }, { key: 'a', label: `Rolling mean ${first(f).year}`, num: 1 }, { key: 'b', label: `Rolling mean ${last(f).year}`, num: 1 }],
      rows: panels.map((p) => ({ name: p.name, mean: kit.fmt(p.mean), a: kit.fmt(first(p).roll), b: kit.fmt(last(p).roll) })) });

    let lastW = 0;
    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), cols = width >= 900 ? 4 : width >= 520 ? 2 : 1, gap = 18;
      const pw = (width - gap * (cols - 1)) / cols, ph = 150, titleH = 20, m = { l: 40, b: 20 };
      const nRows = Math.ceil(panels.length / cols), height = nRows * (ph + titleH) + (nRows - 1) * gap;
      const { svg } = kit.frame(d3, el, { width, height, margin: { t: 0, r: 0, b: 0, l: 0 }, label: `Small multiples of ${v.name} by city, ${opt.shared ? 'shared' : 'independent'} y-axis` });
      const x = d3.scaleTime().domain(d3.extent(panels[0].pts, (p) => p.t)).range([0, pw - m.l - 6]);
      const sharedY = d3.scaleLinear().domain([0, d3.max(panels, (p) => d3.max(p.pts, (q) => q.v))]).nice().range([ph - m.b, 4]);
      const cross = [];
      panels.forEach((p, k) => {
        const ox = (k % cols) * (pw + gap), oy = Math.floor(k / cols) * (ph + titleH + gap);
        svg.append('text').attr('class', 'lab-panel-title' + (p.id === focus.id ? ' is-focus' : '')).attr('x', ox + m.l).attr('y', oy + 13).text(p.name);
        const g = svg.append('g').attr('transform', `translate(${ox + m.l},${oy + titleH})`);
        const y = opt.shared ? sharedY : d3.scaleLinear().domain([0, d3.max(p.pts, (q) => q.v)]).nice().range([ph - m.b, 4]);
        kit.axis(g.append('g'), d3.axisLeft(y).ticks(3).tickSize(0).tickPadding(6), { grid: { attr: 'x2', len: x.range()[1] }, keepDomain: false });
        kit.axis(g.append('g').attr('transform', `translate(0,${ph - m.b})`), d3.axisBottom(x).ticks(d3.timeYear.every(cols >= 4 ? 10 : 5)).tickSizeOuter(0));
        if (v.id === 'pm25') g.append('line').attr('class', 'lab-ref').attr('x2', x.range()[1]).attr('y1', y(WHO_PM25_ANNUAL)).attr('y2', y(WHO_PM25_ANNUAL)).attr('stroke', c.ref);
        g.append('path').attr('d', d3.line().x((q) => x(q.t)).y((q) => y(q.v))(p.pts)).attr('fill', 'none').attr('stroke', c.muted).attr('stroke-width', 1).attr('stroke-opacity', 0.8);
        g.append('path').attr('d', d3.line().defined((q) => Number.isFinite(q.roll)).x((q) => x(q.t)).y((q) => y(q.roll))(p.pts)).attr('fill', 'none')
          .attr('stroke', p.id === focus.id ? c.focus : c.text2).attr('stroke-width', 2).attr('stroke-linejoin', 'round');
        const hair = g.append('line').attr('y1', 4).attr('y2', ph - m.b).attr('stroke', c.text3).attr('stroke-width', 1).style('display', 'none');
        const dot = g.append('circle').attr('r', 4).attr('fill', p.id === focus.id ? c.focus : c.text2).attr('stroke', c.surface).attr('stroke-width', 2).style('display', 'none');
        cross.push({ p, hair, dot, y });
        g.append('rect').attr('class', 'lab-hit').attr('width', x.range()[1]).attr('height', ph - m.b)
          .on('pointermove', (e) => { const i = d3.bisector((q) => q.t).center(p.pts, x.invert(d3.pointer(e)[0])); show(i, e, p); })
          .on('pointerleave', () => { cross.forEach((cr) => { cr.hair.style('display', 'none'); cr.dot.style('display', 'none'); }); kit.hideTip(); });
      });
      const show = (i, e, p) => {
        cross.forEach((cr) => { const q = cr.p.pts[i]; cr.hair.attr('x1', x(q.t)).attr('x2', x(q.t)).style('display', null); cr.dot.attr('cx', x(q.t)).attr('cy', cr.y(q.v)).style('display', null); });
        const q = p.pts[i];
        kit.showTip(e, { title: `${p.name} · ${MONTHS[q.month - 1]} ${q.year}`, rows: [{ value: kit.fmt(q.v), label: `${v.name} (${unit})` }, { value: kit.fmt(q.roll), label: '12-month mean', dim: true }],
          foot: 'The same month is marked in every panel' });
      };
      el.appendChild(kit.legend([{ id: 'm', label: 'Monthly value', color: c.muted, mark: 'line' }, { id: 'r', label: '12-month rolling mean', color: c.text2, mark: 'line' }, { id: 'f', label: `${focus.name} rolling mean`, color: c.focus, mark: 'line' }]));
      if (!opt.shared) { const w = document.createElement('p'); w.className = 'lab-legend-note'; w.textContent = 'Own scale per city: shapes compare, heights do not.'; el.appendChild(w); }
    };
    return kit.responsive(el, draw);
  },
});
