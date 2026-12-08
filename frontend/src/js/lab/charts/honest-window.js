/**
 * Honest-visualization demo: a cherry-picked time window against the full 20-year record.
 * Course topic: honest vs misleading visualization (Phase 5).
 *
 * Left panel: what a chart built to persuade shows (only the chosen years, y-axis zoomed to them).
 * Right panel: the same months inside the full record, on an axis that keeps zero, with both
 * least-squares slopes. The reader can pick any window, jump to the steepest rise or fall, and
 * switch the axis zoom off to see how much of the drama came from the axis alone.
 */
import { registerChart, registerGroup } from '../registry.js';
import { linreg, seasonalAnomalies } from '../data.js';
import { tok } from '../../theme.js';

registerGroup({ id: 'honesty', label: 'Honest charts', blurb: 'The same data can tell opposite stories. Pick a short window of years and compare it with the full 20-year record.' });

const opt = { len: 3, start: null, preset: 'rise', mode: 'raw', zoom: true };
const LENS = [[2, '2 years'], [3, '3 years'], [5, '5 years']];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Slope per year over whole calendar years [y0, y0+len-1] (whole years keep the seasonal cycle balanced). */
function fitWindow(pts, y0, len) {
  const w = pts.filter((p) => p.year >= y0 && p.year < y0 + len && Number.isFinite(p.y));
  return { pts: w, fit: w.length > 6 ? linreg(w.map((p) => p.t), w.map((p) => p.y)) : null };
}

/** Start year of the window with the steepest rising ('rise') or falling ('fall') slope. */
function extremeStart(pts, years, len, kind) {
  let best = null;
  for (let y0 = years[0]; y0 + len - 1 <= years[1]; y0++) {
    const f = fitWindow(pts, y0, len).fit;
    if (!f || !Number.isFinite(f.slope)) continue;
    if (!best || (kind === 'rise' ? f.slope > best.s : f.slope < best.s)) best = { y0, s: f.slope };
  }
  return best ? best.y0 : years[0];
}

registerChart({
  id: 'honest-window',
  group: 'honesty',
  order: 10,
  wide: true,
  title: 'Is the trend real, or is it the window?',
  question: 'Two charts of the same months: a short window drawn to impress, and the full 20-year record with both trend lines.',
  uses: ['var', 'city'],
  render(el, ctx) {
    const { d3, kit, rows, state, varOf, regionOf, opts, setNote, setTable } = ctx;
    const v = varOf(state.var), r = regionOf(state.city), sc = kit.scaleOf(v), unit = kit.unitOf(v);
    const src = opt.mode === 'anom' ? seasonalAnomalies(rows.filter((d) => d.city === state.city), [v.id]) : rows.filter((d) => d.city === state.city);
    const pts = src.map((d) => ({ date: d.date, year: d.year, month: d.month, t: d.year + (d.month - 0.5) / 12, y: d[v.id] / sc }));
    const years = d3.extent(pts, (p) => p.year);
    const rerender = () => { stop(); el._cleanup = this.render(el, ctx); };

    if (opt.preset) opt.start = extremeStart(pts, years, opt.len, opt.preset);
    opt.start = Math.max(years[0], Math.min(opt.start ?? years[0], years[1] - opt.len + 1));

    /* ---------- controls (one row above the chart) ---------- */
    const row = document.createElement('div'); row.className = 'lab-opts-row';
    const presets = document.createElement('div'); presets.className = 'lab-seg'; presets.setAttribute('role', 'group'); presets.setAttribute('aria-label', 'Jump to a window');
    [['rise', 'Steepest rise'], ['fall', 'Steepest fall']].forEach(([k, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = label; b.setAttribute('aria-pressed', String(opt.preset === k));
      b.addEventListener('click', () => { opt.preset = k; rerender(); }); presets.appendChild(b);
    });
    const startOpts = d3.range(years[0], years[1] - opt.len + 2).map((y) => [String(y), `${y}–${y + opt.len - 1}`]);
    row.append(
      kit.select('Window', startOpts, String(opt.start), (y) => { opt.start = +y; opt.preset = null; rerender(); }),
      kit.segmented('Window length', LENS.map(([n, t]) => [String(n), t]), String(opt.len), (n) => { opt.len = +n; rerender(); }),
      presets,
      kit.segmented('Values', [['raw', 'Monthly values'], ['anom', 'Seasonal anomalies']], opt.mode, (m) => { opt.mode = m; rerender(); }),
    );
    const zoom = document.createElement('label'); zoom.className = 'lab-check';
    zoom.innerHTML = `<input type="checkbox" ${opt.zoom ? 'checked' : ''}> Zoom the left chart's y-axis to the window`;
    zoom.querySelector('input').addEventListener('change', (e) => { opt.zoom = e.target.checked; if (lastW) draw(lastW); });
    row.appendChild(zoom);
    opts.replaceChildren(row);

    /* ---------- statistics ---------- */
    const win = fitWindow(pts, opt.start, opt.len);
    const valid = pts.filter((p) => Number.isFinite(p.y));
    const full = linreg(valid.map((p) => p.t), valid.map((p) => p.y));
    const wEnd = opt.start + opt.len - 1;
    const sign = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + kit.fmt(Math.abs(x));
    const ratio = win.fit && full.slope ? win.fit.slope / full.slope : NaN;
    const verdict = !win.fit ? 'The window has too few months to fit a line.'
      : Math.sign(win.fit.slope) !== Math.sign(full.slope) ? `<strong>The window points the opposite way</strong> to the full record.`
        : Math.abs(ratio) >= 1.5 ? `<strong>The window's slope is ${kit.fmt(Math.abs(ratio), 1)}× the full-record slope</strong>, so it exaggerates the long-term change.`
          : `Here the window and the full record roughly agree (${kit.fmt(Math.abs(ratio), 1)}×).`;
    const what = opt.mode === 'anom' ? `${v.name} anomaly` : v.name;
    setNote(`<p>${r.name}, ${what}: ${opt.start}–${wEnd} changes by <strong>${win.fit ? sign(win.fit.slope) : '—'} ${unit}/yr</strong> (${win.pts.length} months). The full ${years[0]}–${years[1]} record changes by <strong>${sign(full.slope)} ${unit}/yr</strong> (${valid.length} months). ${verdict}
      ${opt.zoom ? 'The left chart also starts its y-axis just below the lowest value in the window, which makes any change look steeper.' : 'Both charts now share one y-axis, so only the choice of years differs.'}
      A few years of monthly data are noisy and neighbouring months are correlated, so a short-window slope is weak evidence on its own.</p>`);
    const row2 = (label, a, b, f, n) => ({ w: label, period: `${a}–${b}`, n: String(n), slope: f ? sign(f.slope) : '—', change: f ? sign(f.slope * (b - a + 1)) : '—', r2: f ? kit.fmt(f.r2, 2) : '—' });
    setTable({ caption: `${what} in ${r.name}: window against full record (least squares on monthly values)`, columns: [
      { key: 'w', label: 'Series' }, { key: 'period', label: 'Years' }, { key: 'n', label: 'Months', num: 1 }, { key: 'slope', label: `Slope (${unit}/yr)`, num: 1 },
      { key: 'change', label: `Implied change (${unit})`, num: 1 }, { key: 'r2', label: 'R²', num: 1 }],
    rows: [row2('Chosen window', opt.start, wEnd, win.fit, win.pts.length), row2('Full record', years[0], years[1], full, valid.length)] });

    /* ---------- drawing: two panels, side by side (stacked on narrow screens) ---------- */
    let lastW = 0;
    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), col = { win: tok('--lab-honest-window'), wfit: tok('--lab-honest-wfit'), ffit: tok('--lab-honest-ffit') };
      const stack = width < 720, gap = 32;
      const pw = stack ? width : (width - gap) / 2, ph = Math.max(240, Math.min(320, pw * 0.62));
      const margin = { t: 48, r: 74, b: 34, l: 52 };
      const H = stack ? ph * 2 + gap : ph;
      el.replaceChildren();
      const svg = d3.select(el).append('svg').attr('class', 'lab-svg').attr('width', width).attr('height', H).attr('viewBox', `0 0 ${width} ${H}`)
        .attr('role', 'img').attr('aria-label', `Left: ${what} in ${r.name}, ${opt.start}–${wEnd} only. Right: the full ${years[0]}–${years[1]} record with the window shaded. Values are in the table below.`);
      const iw = pw - margin.l - margin.r, ih = ph - margin.t - margin.b;

      // y-domains: honest = full record, includes zero; misleading = tight to the window
      const fullDom = d3.extent(valid, (p) => p.y); fullDom[0] = Math.min(0, fullDom[0]); fullDom[1] = Math.max(0, fullDom[1]);
      const yFull = d3.scaleLinear().domain(fullDom).nice().range([ih, 0]);
      const wDom = d3.extent(win.pts, (p) => p.y);
      const yWin = opt.zoom && win.pts.length ? d3.scaleLinear().domain([wDom[0] - (wDom[1] - wDom[0]) * 0.04, wDom[1] + (wDom[1] - wDom[0]) * 0.04]).range([ih, 0]) : yFull;
      const xWin = d3.scaleLinear().domain([opt.start, wEnd + 1]).range([0, iw]);
      const xFull = d3.scaleLinear().domain([years[0], years[1] + 1]).range([0, iw]);

      const panel = (i, title, sub) => {
        const g = svg.append('g').attr('transform', `translate(${stack ? margin.l : i * (pw + gap) + margin.l},${(stack ? i * (ph + gap) : 0) + margin.t})`);
        g.append('text').attr('class', 'lab-panel-title').attr('x', -margin.l + 4).attr('y', -30).text(title);
        g.append('text').attr('class', 'lab-panel-sub').attr('x', -margin.l + 4).attr('y', -16).text(sub);
        return g;
      };
      const axes = (g, x, y, yearsTicks) => {
        kit.axis(g.append('g'), d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8), { grid: { attr: 'x2', len: iw }, keepDomain: false });
        kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).tickValues(yearsTicks).tickFormat(d3.format('d')).tickSizeOuter(0));
        if (y.domain()[0] < 0 && y.domain()[1] > 0) g.append('line').attr('class', 'lab-zero').attr('x1', 0).attr('x2', iw).attr('y1', y(0)).attr('y2', y(0));
      };
      const line = (x, y) => d3.line().defined((p) => Number.isFinite(p.y)).x((p) => x(p.t)).y((p) => y(p.y));
      const clip = (g, id) => { g.append('clipPath').attr('id', id).append('rect').attr('width', iw).attr('height', ih); return g.append('g').attr('clip-path', `url(#${id})`); };
      const fitLine = (g0, x, y, f, t0, t1, color, label) => {
        const g = clip(g0, `hw-clip-${Math.random().toString(36).slice(2, 8)}`);
        g.append('path').attr('d', d3.line()([[x(t0), y(f.predict(t0))], [x(t1), y(f.predict(t1))]])).attr('stroke', c.surface).attr('stroke-width', 5).attr('fill', 'none');
        g.append('path').attr('d', d3.line()([[x(t0), y(f.predict(t0))], [x(t1), y(f.predict(t1))]])).attr('stroke', color).attr('stroke-width', 2.5).attr('stroke-linecap', 'round').attr('fill', 'none');
        return { x: x(t1), y: y(f.predict(t1)), label };
      };
      const endLabels = (g, items) => {   // direct labels at line ends, nudged apart, in text ink
        items.sort((a, b) => a.y - b.y);
        for (let i = 1; i < items.length; i++) if (items[i].y - items[i - 1].y < 14) items[i].y = items[i - 1].y + 14;
        items.forEach((it) => g.append('text').attr('class', 'lab-end-label').attr('x', it.x + 6).attr('y', it.y + 4).text(it.label));
      };

      // Left: the cherry-picked chart
      const gL = panel(0, `What a persuasive chart shows`, `${opt.start}–${wEnd} only${opt.zoom ? ', y-axis zoomed' : ''}`);
      axes(gL, xWin, yWin, d3.range(opt.start, wEnd + 1));
      gL.append('path').datum(win.pts).attr('d', line(xWin, yWin)).attr('stroke', col.win).attr('stroke-width', 2).attr('fill', 'none').attr('stroke-linejoin', 'round');
      if (win.fit) endLabels(gL, [fitLine(gL, xWin, yWin, win.fit, opt.start, wEnd + 1, col.wfit, `${sign(win.fit.slope)}/yr`)]);

      // Right: the honest chart
      const gR = panel(1, 'The full record', `${years[0]}–${years[1]}, y-axis from zero`);
      axes(gR, xFull, yFull, d3.range(years[0], years[1] + 1, 5));
      gR.append('rect').attr('class', 'lab-window-band').attr('x', xFull(opt.start)).attr('width', xFull(wEnd + 1) - xFull(opt.start)).attr('y', 0).attr('height', ih);
      gR.append('path').datum(pts).attr('d', line(xFull, yFull)).attr('stroke', c.muted).attr('stroke-width', 1.25).attr('fill', 'none');
      gR.append('path').datum(win.pts).attr('d', line(xFull, yFull)).attr('stroke', col.win).attr('stroke-width', 1.5).attr('fill', 'none');
      const ends = [fitLine(gR, xFull, yFull, full, years[0], years[1] + 1, col.ffit, `${sign(full.slope)}/yr`)];
      if (win.fit) ends.push(fitLine(gR, xFull, yFull, win.fit, opt.start, wEnd + 1, col.wfit, `${sign(win.fit.slope)}/yr`));
      endLabels(gR, ends);

      // Hover + keyboard: crosshair and tooltip on the full-record panel
      const ring = gR.append('circle').attr('r', 5).attr('fill', col.win).attr('stroke', c.surface).attr('stroke-width', 2).style('display', 'none');
      const cross = gR.append('line').attr('class', 'lab-cross').attr('y1', 0).attr('y2', ih).style('display', 'none');
      let idx = -1;
      const show = (i, evt) => {
        idx = Math.max(0, Math.min(pts.length - 1, i)); const p = pts[idx];
        cross.attr('x1', xFull(p.t)).attr('x2', xFull(p.t)).style('display', null);
        if (Number.isFinite(p.y)) ring.attr('cx', xFull(p.t)).attr('cy', yFull(p.y)).style('display', null); else ring.style('display', 'none');
        const inWin = p.year >= opt.start && p.year <= wEnd;
        kit.showTip(evt || kit.focusPoint(ring.node()), { title: `${MON[p.month - 1]} ${p.year}`, rows: [
          { value: Number.isFinite(p.y) ? kit.fmt(p.y) : 'missing', label: `${what} (${unit})` },
          { value: kit.fmt(full.predict(p.t)), label: 'on the full-record trend line' },
          ...(inWin && win.fit ? [{ value: kit.fmt(win.fit.predict(p.t)), label: 'on the window trend line' }] : [])] });
      };
      const hide = () => { idx = -1; ring.style('display', 'none'); cross.style('display', 'none'); kit.hideTip(); };
      const bis = d3.bisector((p) => p.t).center;
      gR.append('rect').attr('class', 'lab-hit').attr('width', iw).attr('height', ih).attr('tabindex', 0).attr('role', 'img')
        .attr('aria-label', `Full record of ${what}. Use the left and right arrow keys to read months.`)
        .on('pointermove', (e) => show(bis(pts, xFull.invert(d3.pointer(e)[0])), e))
        .on('pointerleave', hide).on('blur', hide)
        .on('focus', () => show(pts.findIndex((p) => p.year === opt.start)))
        .on('keydown', (e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1, PageUp: 12, PageDown: -12 }[e.key];
          if (step) { e.preventDefault(); show((idx < 0 ? 0 : idx) + step); } else if (e.key === 'Home') show(0); else if (e.key === 'End') show(pts.length - 1); else if (e.key === 'Escape') hide();
        });

      el.appendChild(kit.legend([
        { id: 'w', label: `Months in the window`, color: col.win, mark: 'line' },
        { id: 'o', label: 'Other months', color: c.muted, mark: 'line' },
        { id: 'wf', label: 'Window trend (least squares)', color: col.wfit, mark: 'line' },
        { id: 'ff', label: 'Full-record trend (least squares)', color: col.ffit, mark: 'line' },
      ], { label: 'Legend' }));
    };

    let stop = kit.responsive(el, draw);
    return () => stop();
  },
});
