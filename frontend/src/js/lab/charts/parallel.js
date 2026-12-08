/**
 * Parallel coordinates with brushing: one line per city-month across Year, PM2.5, AOD, NO₂ and Rain.
 * Drag along any axis to keep only the months inside that range; brushes on several axes combine (AND).
 * Lines are coloured by season; the legend isolates seasons. Kept lines draw on top of a muted context.
 * Course topic: multivariate analysis, interaction (brushing and filtering).
 */
import { registerChart } from '../registry.js';
import { SEASONS } from '../data.js';
import { MONTHS } from '../compare.js';

const opt = { scope: 'city', hidden: new Set() };
const AXES = [
  { id: 'year', name: 'Year', short: 'Year' },
  { id: 'pm25', short: 'PM2.5' },
  { id: 'aod', short: 'AOD' },
  { id: 'no2', short: 'NO₂' },
  { id: 'rain_mm', short: 'Rain' },
];

registerChart({
  id: 'parallel',
  group: 'multivariate',
  order: 30,
  wide: true,
  title: 'What do the worst months have in common?',
  question: 'Parallel coordinates, one line per month. Drag along an axis to filter; combine filters on several axes.',
  uses: ['city'],
  render(el, { d3, kit, rows, varOf, state, regionOf, opts, setNote, setTable }) {
    const city = regionOf(state.city);
    opts.replaceChildren(kit.segmented('Which months', [['city', city.name], ['all', 'All 8 cities']], opt.scope, (s) => { opt.scope = s; brushes.clear(); build(); if (lastW) draw(lastW); }));
    const axes = AXES.map((a) => (a.id === 'year' ? a : { ...a, v: varOf(a.id), name: `${varOf(a.id).name} (${kit.unitOf(varOf(a.id)) || 'unitless'})` }));
    const brushes = new Map();   // axis id -> [lo, hi] in data units
    let data, lastW = 0;

    const build = () => {
      data = rows.filter((d) => (opt.scope === 'all' || d.city === city.id) && AXES.every((a) => a.id === 'year' || Number.isFinite(d[a.id])))
        .map((d) => ({ year: d.year + (d.month - 0.5) / 12, y: d.year, month: d.month, city: d.cityName, si: SEASONS.findIndex((s) => s.id === d.season),
          ...Object.fromEntries(axes.filter((a) => a.v).map((a) => [a.id, d[a.id] / kit.scaleOf(a.v)])) }));
    };
    const keep = (d) => !opt.hidden.has(SEASONS[d.si].id) && [...brushes].every(([id, [lo, hi]]) => d[id] >= lo && d[id] <= hi);

    const summarise = () => {
      const kept = data.filter(keep), scope = opt.scope === 'all' ? 'all 8 cities' : city.name;
      const filt = [...brushes].map(([id, [lo, hi]]) => `${axes.find((a) => a.id === id).short} ${kit.fmt(lo)}–${kit.fmt(hi)}`);
      const bySeason = SEASONS.map((s, i) => ({ s, n: kept.filter((d) => d.si === i).length }));
      setNote(filt.length
        ? `<p><strong>${kept.length} of ${data.length} months</strong> in ${scope} pass the filter (${filt.join('; ')}). By season: ${bySeason.map((b) => `${b.s.name} ${b.n}`).join(', ')}. Mean rain of these months ${kit.fmt(d3.mean(kept, (d) => d.rain_mm))} mm vs ${kit.fmt(d3.mean(data, (d) => d.rain_mm))} mm overall. Click an axis outside its box to clear that filter.</p>`
        : `<p>${data.length} months in ${scope}. Each line is one month. Try dragging over the top of the PM2.5 axis and see where those months sit on AOD, NO₂ and rain, and which seasons they come from. Lines that cross between two neighbouring axes mean those variables move in opposite directions; parallel lines mean they move together.</p>`);
      setTable({ caption: `Months passing the current filter, ${scope}: mean of each variable by season`, columns: [
        { key: 's', label: 'Season' }, { key: 'n', label: 'Months', num: 1 }, ...axes.filter((a) => a.v).map((a) => ({ key: a.id, label: a.short, num: 1 }))],
      rows: SEASONS.map((s, i) => { const k = kept.filter((d) => d.si === i); return { s: s.name, n: String(k.length), ...Object.fromEntries(axes.filter((a) => a.v).map((a) => [a.id, kit.fmt(d3.mean(k, (d) => d[a.id]))])) }; }) });
    };

    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), height = Math.max(340, Math.min(440, width * 0.45));
      const margin = { t: 34, r: 36, b: 16, l: 36 };
      const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `Parallel coordinates of ${axes.map((a) => a.short).join(', ')}, one line per month` });
      const x = d3.scalePoint().domain(axes.map((a) => a.id)).range([0, iw]);
      const y = Object.fromEntries(axes.map((a) => [a.id, d3.scaleLinear().domain(d3.extent(data, (d) => d[a.id])).nice().range([ih, 0])]));
      const line = (d) => d3.line()(axes.map((a) => [x(a.id), y[a.id](d[a.id])]));

      const ctxG = g.append('g'), keptG = g.append('g');
      const paint = () => {
        const kept = data.filter(keep), rest = data.filter((d) => !keep(d));
        ctxG.selectAll('path').data(rest).join('path').attr('d', line).attr('fill', 'none').attr('stroke', c.muted).attr('stroke-opacity', opt.scope === 'all' ? 0.08 : 0.18).attr('stroke-width', 1);
        keptG.selectAll('path').data(kept).join('path').attr('d', line).attr('fill', 'none').attr('stroke', (d) => c.season[d.si])
          .attr('stroke-opacity', kept.length > 600 ? 0.25 : kept.length > 150 ? 0.45 : 0.8).attr('stroke-width', kept.length > 150 ? 1 : 1.5);
      };
      paint();

      axes.forEach((a) => {
        const ag = g.append('g').attr('transform', `translate(${x(a.id)},0)`);
        kit.axis(ag, d3.axisLeft(y[a.id]).ticks(5).tickSize(4).tickFormat(a.id === 'year' ? d3.format('d') : null));
        ag.append('text').attr('class', 'lab-panel-title').attr('y', -14).attr('text-anchor', x(a.id) < 10 ? 'start' : x(a.id) > iw - 10 ? 'end' : 'middle').text(a.short);
        const br = d3.brushY().extent([[-14, 0], [14, ih]])
          .on('brush end', (e) => {
            if (e.selection) brushes.set(a.id, e.selection.map(y[a.id].invert).sort((p, q) => p - q)); else brushes.delete(a.id);
            paint(); if (e.type === 'end') summarise();
          });
        const bg = ag.append('g').attr('class', 'lab-brush').call(br);
        bg.select('.overlay').attr('aria-hidden', 'true');
        if (brushes.has(a.id)) bg.call(br.move, brushes.get(a.id).map(y[a.id]).sort((p, q) => p - q));
      });

      // hover: nearest line at the pointer's x, read from the closest axis
      g.append('rect').attr('class', 'lab-hit').attr('width', iw).attr('height', ih).lower();
      g.on('pointermove.tip', (e) => {
        const [px, py] = d3.pointer(e, g.node());
        const ax = axes.reduce((best, a) => (Math.abs(x(a.id) - px) < Math.abs(x(best.id) - px) ? a : best), axes[0]);
        const kept = data.filter(keep); if (!kept.length) return;
        const d = kept.reduce((best, p) => (Math.abs(y[ax.id](p[ax.id]) - py) < Math.abs(y[ax.id](best[ax.id]) - py) ? p : best), kept[0]);
        if (Math.abs(y[ax.id](d[ax.id]) - py) > 12) return kit.hideTip();
        kit.showTip(e, { title: `${d.city} · ${MONTHS[d.month - 1]} ${d.y}`, rows: [
          ...axes.filter((a) => a.v).map((a) => ({ value: kit.fmt(d[a.id]), label: a.short, dim: a.id !== ax.id })), { value: SEASONS[d.si].name, label: 'season', color: c.season[d.si] }] });
      }).on('pointerleave.tip', kit.hideTip);

      el.appendChild(kit.legend(SEASONS.map((s, i) => ({ id: s.id, label: `${s.name} (${s.span})`, color: c.season[i], mark: 'line', active: !opt.hidden.has(s.id) })),
        { label: 'Seasons (click to hide or show)', onToggle: (id) => { if (opt.hidden.has(id)) opt.hidden.delete(id); else if (opt.hidden.size < SEASONS.length - 1) opt.hidden.add(id); draw(lastW); summarise(); } }));
      const key = document.createElement('p'); key.className = 'lab-legend-note';
      key.innerHTML = `<i class="lab-key lab-key-line" style="--c:${c.muted}" aria-hidden="true"></i> Grey lines: months filtered out. Season colours are hard to tell apart for some colour-blind readers: hide seasons with the legend to compare them.`;
      el.appendChild(key);
    };

    build(); summarise();
    return kit.responsive(el, draw);
  },
});
