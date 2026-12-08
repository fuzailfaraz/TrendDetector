/**
 * Slopegraph: each city's yearly mean of the selected variable in the first year vs the last year.
 * Both ends are direct-labelled (name + value); the focus city is highlighted, the rest muted.
 * A single year is noisy, so a toggle compares 3-year averages (2005–07 vs 2022–24) instead.
 */
import { registerChart } from '../registry.js';
import { annualMeans, periodMean, dodge } from '../compare.js';

const opt = { span: 1 };

registerChart({
  id: 'slopegraph',
  title: 'Which cities changed most between 2005 and 2024?',
  question: 'Slopegraph of the yearly mean at the start and end of the record, one line per city.',
  uses: ['var', 'city'],
  render(el, { d3, kit, rows, vars, regions, state, varOf, regionOf, opts, setNote, setTable, pick }) {
    const v = varOf(state.var), sc = kit.scaleOf(v), unit = kit.unitOf(v), focus = regionOf(state.city);
    const annual = annualMeans(rows, vars.map((x) => x.id));
    const years = [...new Set(annual.map((d) => d.year))].sort((a, b) => a - b), y0 = years[0], y1 = years.at(-1);
    opts.replaceChildren(kit.segmented('Compare', [['1', `${y0} vs ${y1}`], ['3', `3-year averages`]], String(opt.span), (s) => { opt.span = +s; update(); }));

    let data, lastW = 0, L, R;
    const update = () => {
      const a = years.slice(0, opt.span), b = years.slice(-opt.span);
      L = opt.span === 1 ? String(y0) : `${a[0]}–${String(a.at(-1)).slice(2)}`; R = opt.span === 1 ? String(y1) : `${b[0]}–${String(b.at(-1)).slice(2)}`;
      data = regions.map((r) => ({ id: r.id, name: r.name, a: periodMean(annual, r.id, v.id, a) / sc, b: periodMean(annual, r.id, v.id, b) / sc }))
        .map((d) => ({ ...d, ch: d.b - d.a, pc: (d.b / d.a - 1) * 100 }));
      const up = data.filter((d) => d.ch > 0).length, f = data.find((d) => d.id === focus.id), worst = [...data].sort((p, q) => q.pc - p.pc)[0];
      setNote(`<p>${v.name}: ${up} of ${data.length} cities are higher in ${R} than in ${L}. ${focus.name} went from ${kit.fmt(f.a)} to ${kit.fmt(f.b)} ${unit} (${f.pc >= 0 ? '+' : '−'}${kit.fmt(Math.abs(f.pc), 1)}%). ${worst.pc >= 0 ? 'The largest rise is' : 'Every city fell; the smallest fall is'} ${worst.name} (${worst.pc >= 0 ? '+' : '−'}${kit.fmt(Math.abs(worst.pc), 1)}%). Two endpoints hide everything in between: open a city in the explorer before calling this a trend${opt.span === 1 ? ', and switch to 3-year averages to damp single-year noise' : ''}.</p>`);
      setTable({ caption: `${v.name}, yearly mean (${unit})`, columns: [{ key: 'name', label: 'City' }, { key: 'a', label: L, num: 1 }, { key: 'b', label: R, num: 1 }, { key: 'ch', label: 'Change', num: 1 }, { key: 'pc', label: 'Change %', num: 1 }],
        rows: [...data].sort((p, q) => q.pc - p.pc).map((d) => ({ name: d.name, a: kit.fmt(d.a), b: kit.fmt(d.b), ch: (d.ch >= 0 ? '+' : '−') + kit.fmt(Math.abs(d.ch)), pc: (d.pc >= 0 ? '+' : '−') + kit.fmt(Math.abs(d.pc), 1) + '%' })) });
      if (lastW) draw(lastW);
    };

    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), height = 380, labW = Math.min(150, width * 0.3);
      const margin = { t: 30, r: labW, b: 12, l: labW };
      const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `Slopegraph of ${v.name}, ${L} versus ${R}, by city` });
      const all = data.flatMap((d) => [d.a, d.b]);
      const y = d3.scaleLinear().domain(d3.extent(all)).nice().range([ih, 0]);
      [[0, L, 'end'], [iw, R, 'start']].forEach(([x, t, anchor]) => {
        g.append('line').attr('x1', x).attr('x2', x).attr('y2', ih).attr('stroke', c.grid);
        g.append('text').attr('class', 'viz-panel-title').attr('x', x).attr('y', -12).attr('text-anchor', anchor === 'end' ? 'end' : 'start').text(t);
      });
      const order = [...data].sort((p, q) => (p.id === focus.id) - (q.id === focus.id));   // focus drawn last (on top)
      const isF = (d) => d.id === focus.id;
      g.append('g').selectAll('line').data(order).join('line').attr('x1', 0).attr('x2', iw).attr('y1', (d) => y(d.a)).attr('y2', (d) => y(d.b))
        .attr('stroke', (d) => (isF(d) ? c.focus : c.muted)).attr('stroke-width', (d) => (isF(d) ? 3 : 2)).attr('stroke-linecap', 'round');
      g.append('g').selectAll('circle').data(order.flatMap((d) => [{ d, x: 0, v: d.a }, { d, x: iw, v: d.b }])).join('circle')
        .attr('cx', (p) => p.x).attr('cy', (p) => y(p.v)).attr('r', (p) => (isF(p.d) ? 5 : 4)).attr('fill', (p) => (isF(p.d) ? c.focus : c.muted)).attr('stroke', c.surface).attr('stroke-width', 2);
      // labels, de-overlapped per side; text in text inks
      const side = (key, x, anchor, fmt) => {
        const items = dodge(data.map((d) => ({ d, y: y(d[key]) })), 14, 4, ih);
        g.append('g').selectAll('text').data(items).join('text').attr('class', (p) => (isF(p.d) ? 'viz-direct' : 'viz-ref-label'))
          .attr('x', x).attr('y', (p) => p.y + 4).attr('text-anchor', anchor).text((p) => fmt(p.d));
      };
      side('a', -10, 'end', (d) => `${d.name} ${kit.fmt(d.a)}`);
      side('b', iw + 10, 'start', (d) => `${kit.fmt(d.b)} ${d.name} ${d.pc >= 0 ? '▲' : '▼'}`);
      // hover per line (generous hit band)
      g.append('g').selectAll('line').data(data).join('line').attr('class', 'viz-hit').attr('stroke', 'transparent').attr('stroke-width', 14).attr('tabindex', 0)
        .attr('x1', 0).attr('x2', iw).attr('y1', (d) => y(d.a)).attr('y2', (d) => y(d.b))
        .attr('aria-label', (d) => `${d.name}: ${kit.fmt(d.a)} in ${L}, ${kit.fmt(d.b)} in ${R}`)
        .on('pointerenter pointermove', (e, d) => tip(e, d)).on('pointerleave blur', kit.hideTip).on('focus', function (e, d) { tip(kit.focusPoint(this), d); })
        .call((sel) => { if (pick) kit.pickable(sel, (d) => pick({ city: d.id })); });
      const tip = (pt, d) => kit.showTip(pt, { title: d.name, rows: [{ value: kit.fmt(d.a), label: `${L} (${unit})` }, { value: kit.fmt(d.b), label: `${R} (${unit})` },
        { value: `${d.pc >= 0 ? '+' : '−'}${kit.fmt(Math.abs(d.pc), 1)}%`, label: 'change' }], foot: pick && !isF(d) ? 'Click to add to the comparison' : undefined });
      const key = document.createElement('p'); key.className = 'viz-legend-note';
      key.textContent = `▲ higher in ${R}, ▼ lower. Axis is ${v.name} (${unit}) and does not start at zero: compare slopes, not heights.`;
      el.appendChild(key);
    };

    update();
    return kit.responsive(el, draw);
  },
});
