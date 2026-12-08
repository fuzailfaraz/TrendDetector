/**
 * PCA biplot: every city-year as a point on two principal components, coloured and shaped by region,
 * with loading arrows showing which variable-months push a point which way.
 * The focus city is traced year by year; hovering a point draws lines to its 3 nearest city-years in the full 48-D space.
 * Course topic: dimensionality reduction (PCA).
 */
import { registerChart } from '../registry.js';
import { withDimred, groupIndex, groupSymbols, cityLabels, groupLegendItems, pointTip } from '../dimred.js';

const opt = { a: 0, b: 1, arrows: 'var' };
const AXIS_HINT = ['higher overall pollution', 'drier, dustier'];

registerChart({
  id: 'pca-biplot',
  group: 'similarity',
  order: 30,
  wide: true,
  title: 'Which cities and years have similar pollution profiles?',
  question: 'PCA biplot: each dot is one city in one year. Dots close together had similar monthly PM2.5, AOD, rain and NO₂. Arrows show what each direction means.',
  uses: ['var', 'city'],
  render(el, ctx) {
    const { d3, kit, state, regionOf, opts, setNote, setTable } = ctx;
    return withDimred(el, ctx, (data) => {
      const ev = data.pca.explained, P = data.points, city = regionOf(state.city);
      const vMeta = data.meta.vars.find((x) => x.id === state.var) || data.meta.vars[0];
      const pcOpts = [0, 1, 2, 3].map((i) => [String(i), `PC${i + 1} (${kit.pct(ev[i])})`]);
      const row = document.createElement('div'); row.className = 'lab-opts-row';
      row.append(
        kit.select('Horizontal', pcOpts, String(opt.a), (x) => { opt.a = +x; if (opt.a === opt.b) opt.b = opt.a === 0 ? 1 : 0; rerender(); }),
        kit.select('Vertical', pcOpts, String(opt.b), (x) => { opt.b = +x; if (opt.a === opt.b) opt.a = opt.b === 0 ? 1 : 0; rerender(); }),
        kit.segmented('Arrows', [['var', `${vMeta.name}, 12 months`], ['best', 'Strongest month of each variable']], opt.arrows, (m) => { opt.arrows = m; if (lastW) draw(lastW); }),
      );
      opts.replaceChildren(row);
      let lastW = 0, stop = () => {};
      const rerender = () => { stop(); stop = start(); };

      const start = () => {
        const { a, b } = opt;
        // city summary for the note and the table
        const cities = d3.groups(P, (d) => d.cityName).map(([name, ps]) => ({
          name, id: ps[0].city, group: ps[0].group, pa: d3.mean(ps, (d) => d.pc[a]), pb: d3.mean(ps, (d) => d.pc[b]),
          early: d3.mean(ps.filter((d) => d.year <= 2009), (d) => d.pc[0]), late: d3.mean(ps.filter((d) => d.year >= 2020), (d) => d.pc[0]),
        })).sort((x, y) => y.pa - x.pa);
        const fc = cities.find((x) => x.id === city.id);
        const rise = [...cities].sort((x, y) => (y.late - y.early) - (x.late - x.early));
        setNote(`<p>${a === 0 && b === 1 ? `<strong>Right = dirtier in every month</strong> (PC1); <strong>up = drier and dustier</strong> (PC2). ` : ''}Together PC${a + 1} and PC${b + 1} show ${kit.pct(ev[a] + ev[b])} of the variation. Each city's 20 years form a tight cloud, so <strong>the city matters far more than the year</strong>. ${cities[0].name} sits furthest right and ${cities.at(-1).name} furthest left on PC${a + 1}. Over time the clouds drift right: PC1 rose most in ${rise[0].name} and ${rise[1].name} (2005–09 → 2020–24). The line traces ${city.name} year by year${fc ? ` (PC1 ${kit.fmt(fc.early, 1)} → ${kit.fmt(fc.late, 1)})` : ''}. Hover a dot to see its 3 truly nearest city-years: on a 2-D map, close is not always close.</p>`);
        setTable({ caption: `Average position of each city's 20 years on PC${a + 1} and PC${b + 1}, and PC1 drift`, columns: [
          { key: 'name', label: 'City' }, { key: 'g', label: 'Region' }, { key: 'pa', label: `PC${a + 1} mean`, num: 1 }, { key: 'pb', label: `PC${b + 1} mean`, num: 1 },
          { key: 'e', label: 'PC1 2005–09', num: 1 }, { key: 'l', label: 'PC1 2020–24', num: 1 }],
        rows: cities.map((x) => ({ name: x.name, g: data.meta.groups.find((g) => g.id === x.group).name, pa: kit.fmt(x.pa, 2), pb: kit.fmt(x.pb, 2), e: kit.fmt(x.early, 2), l: kit.fmt(x.late, 2) })) });
        return kit.responsive(el, draw);
      };

      const draw = (width) => {
        lastW = width;
        const { a, b } = opt, c = kit.colors(), sym = groupSymbols(d3);
        const height = Math.max(360, Math.min(560, width * 0.62));
        const margin = { t: 16, r: 24, b: 48, l: 56 };
        const { svg, g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `PCA biplot of ${P.length} city-years on PC${a + 1} and PC${b + 1}, coloured by region` });
        const pad = (e) => { const s = (e[1] - e[0]) * 0.06; return [e[0] - s, e[1] + s]; };
        const x = d3.scaleLinear().domain(pad(d3.extent(P, (d) => d.pc[a]))).nice().range([0, iw]);
        const y = d3.scaleLinear().domain(pad(d3.extent(P, (d) => d.pc[b]))).nice().range([ih, 0]);
        kit.axis(g.append('g'), d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8), { grid: { attr: 'x2', len: iw }, keepDomain: false });
        kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).ticks(Math.max(3, Math.floor(iw / 90))).tickSizeOuter(0));
        kit.axisTitle(g, `PC${a + 1} (${kit.pct(ev[a])})${AXIS_HINT[a] ? ` → ${AXIS_HINT[a]}` : ''}`, { x: iw / 2, y: ih + 40 });
        kit.axisTitle(g, `PC${b + 1} (${kit.pct(ev[b])})${AXIS_HINT[b] ? ` → ${AXIS_HINT[b]}` : ''}`, { x: -42, y: ih / 2, rotate: true });
        g.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 0).attr('y2', ih).attr('stroke', c.axis);
        g.append('line').attr('x1', 0).attr('x2', iw).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', c.axis);

        // focus city: thin year-by-year trace under the dots, end years labelled
        const fp = P.filter((d) => d.city === city.id).sort((p, q) => p.year - q.year);
        g.append('path').attr('d', d3.line().x((d) => x(d.pc[a])).y((d) => y(d.pc[b]))(fp)).attr('fill', 'none').attr('stroke', c.text2).attr('stroke-width', 1).attr('stroke-opacity', 0.7);

        const nnLayer = g.append('g');
        g.append('g').selectAll('path').data(P).join('path')
          .attr('transform', (d) => `translate(${x(d.pc[a])},${y(d.pc[b])})`).attr('d', (d) => d3.symbol(sym[groupIndex(data, d.group)], d.city === city.id ? 70 : 52)())
          .attr('fill', (d) => c.group[groupIndex(data, d.group)]).attr('fill-opacity', 0.85)
          .attr('stroke', (d) => (d.city === city.id ? c.text : c.surface)).attr('stroke-width', (d) => (d.city === city.id ? 1.5 : 1));
        [fp[0], fp.at(-1)].forEach((d) => g.append('text').attr('class', 'lab-ref-label').attr('x', x(d.pc[a]) + 8).attr('y', y(d.pc[b]) - 6).text(d.year));

        // loading arrows (scaled to the score cloud for display only)
        const L = data.pca.loadings, F = data.features;
        const len = (i) => Math.hypot(L[i][a], L[i][b]);
        const idx = opt.arrows === 'var'
          ? F.map((f, i) => i).filter((i) => F[i].var === vMeta.id)
          : data.meta.vars.map((vv) => F.map((f, i) => i).filter((i) => F[i].var === vv.id).sort((p, q) => len(q) - len(p))[0]);
        const s = 0.9 * Math.min(Math.max(...x.domain().map(Math.abs)), Math.max(...y.domain().map(Math.abs))) / Math.max(...F.map((f, i) => len(i)));
        const mk = `lab-arrow-${Math.random().toString(36).slice(2, 7)}`;
        svg.append('defs').append('marker').attr('id', mk).attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5).attr('markerWidth', 7).attr('markerHeight', 7).attr('orient', 'auto-start-reverse')
          .append('path').attr('d', 'M0,0L10,5L0,10Z').attr('fill', c.text2);
        const ag = g.append('g').attr('class', 'lab-arrows');
        const labelled = new Set([...idx].sort((p, q) => len(q) - len(p)).slice(0, 4));
        idx.forEach((i) => {
          const ex = x(L[i][a] * s), ey = y(L[i][b] * s);
          ag.append('line').attr('x1', x(0)).attr('y1', y(0)).attr('x2', ex).attr('y2', ey).attr('stroke', c.surface).attr('stroke-width', 4);
          ag.append('line').attr('x1', x(0)).attr('y1', y(0)).attr('x2', ex).attr('y2', ey).attr('stroke', c.text2).attr('stroke-width', 1.25).attr('marker-end', `url(#${mk})`);
          if (labelled.has(i)) {
            const ang = Math.atan2(ey - y(0), ex - x(0));
            const t = ag.append('text').attr('class', 'lab-arrow-label').attr('x', ex + Math.cos(ang) * 10).attr('y', ey + Math.sin(ang) * 10 + 4)
              .attr('text-anchor', Math.cos(ang) > 0.3 ? 'start' : Math.cos(ang) < -0.3 ? 'end' : 'middle').text(opt.arrows === 'var' ? F[i].label.split(' ').pop() : F[i].label);
            t.clone(true).lower().attr('class', 'lab-arrow-label lab-halo');
          }
        });
        cityLabels(g, P, (d) => x(d.pc[a]), (d) => y(d.pc[b]));

        // hover: nearest dot; lines to its 3 nearest city-years in 48-D
        const del = d3.Delaunay.from(P, (d) => x(d.pc[a]), (d) => y(d.pc[b]));
        const ring = g.append('circle').attr('r', 8).attr('fill', 'none').attr('stroke', c.text).attr('stroke-width', 2).style('display', 'none');
        const clear = () => { ring.style('display', 'none'); nnLayer.selectAll('*').remove(); kit.hideTip(); };
        g.append('rect').attr('class', 'lab-hit').attr('width', iw).attr('height', ih)
          .on('pointermove', (e) => {
            const [px, py] = d3.pointer(e), d = P[del.find(px, py)];
            if (!d || Math.hypot(x(d.pc[a]) - px, y(d.pc[b]) - py) > 40) return clear();
            ring.attr('cx', x(d.pc[a])).attr('cy', y(d.pc[b])).style('display', null);
            nnLayer.selectAll('line').data(d.nn.map((j) => P[j])).join('line').attr('x1', x(d.pc[a])).attr('y1', y(d.pc[b]))
              .attr('x2', (q) => x(q.pc[a])).attr('y2', (q) => y(q.pc[b])).attr('stroke', c.text).attr('stroke-width', 1.25).attr('stroke-dasharray', '3 3');
            kit.showTip(e, pointTip(data, d, [{ value: kit.fmt(d.pc[a], 2), label: `PC${a + 1} score` }, { value: kit.fmt(d.pc[b], 2), label: `PC${b + 1} score` }]));
          })
          .on('pointerleave', clear);

        el.appendChild(kit.legend(groupLegendItems(data, c), { label: 'Regions' }));
        const note = document.createElement('p'); note.className = 'lab-legend-note';
        note.innerHTML = `<i class="lab-key lab-key-arrow" aria-hidden="true"></i> Arrows: ${opt.arrows === 'var' ? `${vMeta.name} in each month (change it with the Variable filter)` : 'the strongest month of each variable'}. A dot far along an arrow is high in that feature. Outlined dots and the thin line: ${city.name}. Dashed lines on hover: nearest city-years in all 48 dimensions.`;
        el.appendChild(note);
      };
      stop = start();
      return () => stop();
    });
  },
});
