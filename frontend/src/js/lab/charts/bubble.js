/**
 * Animated bubble chart (Rosling-style): one bubble per city per year.
 * x = AOD, y = PM2.5, area = NO₂ (annual means). Play steps through 2005–2024; the focus city leaves a trail.
 * Identity: the focus city is highlighted and every bubble is direct-labelled, so no 8-hue palette is needed
 * (eight categorical hues cannot all be told apart in a scatter, see the dataviz palette rules).
 * Course topic: multivariate analysis, animation, pre-attentive highlighting.
 */
import { registerChart } from '../registry.js';
import { annualMeans } from '../compare.js';

const opt = { year: 2005, playing: false };
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

registerChart({
  id: 'bubble',
  group: 'multivariate',
  order: 10,
  wide: true,
  title: 'Do dust, fine particles and NO₂ rise together over the years?',
  question: 'Animated bubble chart of yearly means: aerosol optical depth across, PM2.5 up, NO₂ as bubble area. Press play to step through 2005–2024.',
  uses: ['city'],
  render(el, { d3, kit, rows, vars, state, varOf, regionOf, opts, setNote, setTable }) {
    const vx = varOf('aod'), vy = varOf('pm25'), vs = varOf('no2');
    const sx = kit.scaleOf(vx), sy = kit.scaleOf(vy), ss = kit.scaleOf(vs);
    const annual = annualMeans(rows, vars.map((v) => v.id)).map((d) => ({ ...d, x: d.aod / sx, y: d.pm25 / sy, s: d.no2 / ss }));
    const years = [...new Set(annual.map((d) => d.year))].sort((a, b) => a - b);
    if (!years.includes(opt.year)) opt.year = years[0];
    const focus = regionOf(state.city);

    // controls: play/pause + year slider (keyboard and screen-reader friendly)
    const row = document.createElement('div'); row.className = 'lab-opts-row lab-player';
    const play = document.createElement('button'); play.type = 'button'; play.className = 'chip lab-play';
    const yl = document.createElement('label'); yl.className = 'lab-threshold';
    const yt = document.createElement('span'); yt.textContent = 'Year';
    const slider = document.createElement('input'); slider.type = 'range'; slider.min = years[0]; slider.max = years.at(-1); slider.step = 1; slider.value = opt.year;
    const out = document.createElement('output'); out.className = 'num'; out.textContent = opt.year;
    yl.append(yt, slider, out);
    row.append(play, yl);
    opts.replaceChildren(row);

    let timer = 0, lastW = 0, scene = null;
    const setPlaying = (on) => {
      opt.playing = on; play.textContent = on ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(on));
      clearInterval(timer);
      if (on) {
        if (opt.year >= years.at(-1)) setYear(years[0]);
        timer = setInterval(() => { if (opt.year >= years.at(-1)) return setPlaying(false); setYear(opt.year + 1); }, 900);
      }
    };
    const setYear = (yr) => { opt.year = yr; slider.value = yr; out.textContent = yr; scene?.update(true); describe(); };
    play.addEventListener('click', () => setPlaying(!opt.playing));
    slider.addEventListener('input', () => { setPlaying(false); setYear(+slider.value); });

    const describe = () => {
      const cur = annual.filter((d) => d.year === opt.year).sort((a, b) => b.y - a.y);
      const f0 = annual.find((d) => d.city === focus.id && d.year === years[0]), f1 = annual.find((d) => d.city === focus.id && d.year === years.at(-1));
      setNote(`<p>In <strong>${opt.year}</strong> the highest yearly PM2.5 was in ${cur[0].cityName} (${kit.fmt(cur[0].y)} ${kit.unitOf(vy)}), the lowest in ${cur.at(-1).cityName} (${kit.fmt(cur.at(-1).y)}). ${focus.name} moved from AOD ${kit.fmt(f0.x)} and PM2.5 ${kit.fmt(f0.y)} in ${years[0]} to AOD ${kit.fmt(f1.x)} and PM2.5 ${kit.fmt(f1.y)} in ${years.at(-1)}. Cities line up along a rising diagonal: hazier air (higher AOD) comes with more fine particles. ${(() => { const big = [...cur].sort((a, b) => b.s - a.s)[0]; return `The biggest bubble (most NO₂, a traffic and industry signal) is ${big.cityName}. `; })()}Yearly means hide the winter peaks; see the calendar heatmap for those.</p>`);
      setTable({ caption: `Yearly means, ${opt.year} (move the slider to change year)`, columns: [
        { key: 'city', label: 'City' }, { key: 'pm25', label: `PM2.5 (${kit.unitOf(vy)})`, num: 1 }, { key: 'aod', label: 'AOD', num: 1 }, { key: 'no2', label: `NO₂ (${kit.unitOf(vs)})`, num: 1 }],
      rows: cur.map((d) => ({ city: d.cityName, pm25: kit.fmt(d.y), aod: kit.fmt(d.x, 3), no2: kit.fmt(d.s, 2) })) });
    };

    const draw = (width) => {
      lastW = width;
      const c = kit.colors(), height = Math.max(340, Math.min(480, width * 0.55));
      const margin = { t: 16, r: 24, b: 48, l: 60 };
      const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `Animated bubble chart of yearly PM2.5 against AOD, bubble area NO₂, by city` });
      const x = d3.scaleLinear().domain([0, d3.max(annual, (d) => d.x)]).nice().range([0, iw]);
      const y = d3.scaleLinear().domain([0, d3.max(annual, (d) => d.y)]).nice().range([ih, 0]);
      const r = d3.scaleSqrt().domain([0, d3.max(annual, (d) => d.s)]).range([0, Math.max(14, Math.min(30, iw / 28))]);
      kit.axis(g.append('g'), d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8), { grid: { attr: 'x2', len: iw }, keepDomain: false });
      kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).ticks(Math.max(3, Math.floor(iw / 90))).tickSizeOuter(0));
      kit.axisTitle(g, `${vx.name} (unitless)`, { x: iw / 2, y: ih + 40 });
      kit.axisTitle(g, `${vy.name} (${kit.unitOf(vy)})`, { x: -46, y: ih / 2, rotate: true });

      // big faint year behind the data (the animation's clock)
      const yearText = g.append('text').attr('class', 'lab-bubble-year').attr('x', iw - 4).attr('y', ih - 10).attr('text-anchor', 'end');
      const trail = g.append('path').attr('fill', 'none').attr('stroke', c.focus).attr('stroke-width', 2).attr('stroke-opacity', 0.55);
      const trailDots = g.append('g');
      const bubbles = g.append('g'), labels = g.append('g');
      const dur = () => (reduced() ? 0 : 750);

      const update = (animate) => {
        const cur = annual.filter((d) => d.year === opt.year).sort((a, b) => b.s - a.s);   // big first, so small bubbles stay on top
        yearText.text(opt.year);
        const path = annual.filter((d) => d.city === focus.id && d.year <= opt.year);
        trail.attr('d', d3.line().x((d) => x(d.x)).y((d) => y(d.y))(path));
        trailDots.selectAll('circle').data(path.slice(0, -1), (d) => d.year).join('circle').attr('r', 2.5).attr('fill', c.focus).attr('fill-opacity', 0.6).attr('cx', (d) => x(d.x)).attr('cy', (d) => y(d.y));
        const t = d3.transition().duration(animate ? dur() : 0).ease(d3.easeCubicInOut);
        bubbles.selectAll('circle').data(cur, (d) => d.city).join(
          (en) => en.append('circle').attr('cx', (d) => x(d.x)).attr('cy', (d) => y(d.y)).attr('r', (d) => r(d.s)),
        ).attr('fill', (d) => (d.city === focus.id ? c.focus : c.muted)).attr('fill-opacity', (d) => (d.city === focus.id ? 0.85 : 0.6))
          .attr('stroke', c.surface).attr('stroke-width', 2).order()
          .transition(t).attr('cx', (d) => x(d.x)).attr('cy', (d) => y(d.y)).attr('r', (d) => r(d.s));
        // label positions: right of the bubble, nudged down when two labels would overlap
        const pos = new Map(), placed = [];
        [...cur].sort((p, q) => y(p.y) - y(q.y)).forEach((d) => {
          const lx = x(d.x) + r(d.s) + 4; let ly = y(d.y) + 4;
          while (placed.some((p) => Math.abs(p.x - lx) < 70 && Math.abs(p.y - ly) < 12)) ly += 12;
          placed.push({ x: lx, y: ly }); pos.set(d.city, [lx, ly]);
        });
        labels.selectAll('text').data(cur, (d) => d.city).join((en) => en.append('text').attr('x', (d) => x(d.x)).attr('y', (d) => y(d.y)))
          .attr('class', (d) => (d.city === focus.id ? 'lab-direct' : 'lab-ref-label')).text((d) => d.cityName)
          .transition(t).attr('x', (d) => pos.get(d.city)[0]).attr('y', (d) => pos.get(d.city)[1]);
        // hit targets (bigger than the mark), keyboard focusable
        hits.selectAll('circle').data(cur, (d) => d.city).join('circle').attr('class', 'lab-hit').attr('tabindex', 0).attr('role', 'img')
          .attr('cx', (d) => x(d.x)).attr('cy', (d) => y(d.y)).attr('r', (d) => Math.max(12, r(d.s) + 4))
          .attr('aria-label', (d) => `${d.cityName} ${d.year}: PM2.5 ${kit.fmt(d.y)}, AOD ${kit.fmt(d.x, 3)}, NO₂ ${kit.fmt(d.s, 2)}`)
          .on('pointerenter pointermove', (e, d) => tip(e, d)).on('pointerleave blur', kit.hideTip)
          .on('focus', function (e, d) { tip(kit.focusPoint(this), d); });
      };
      const hits = g.append('g');
      const tip = (pt, d) => kit.showTip(pt, { title: `${d.cityName} · ${d.year}`, rows: [
        { value: kit.fmt(d.y), label: `${vy.name} (${kit.unitOf(vy)})` }, { value: kit.fmt(d.x, 3), label: vx.name }, { value: kit.fmt(d.s, 2), label: `${vs.name} (${kit.unitOf(vs)})` }],
      foot: 'Yearly means of 12 monthly values' });
      update(false);
      scene = { update };

      // size key + focus key
      const lg = kit.legend([{ id: 'f', label: `${focus.name} (trail shows earlier years)`, color: c.focus, mark: 'circle' }, { id: 'o', label: 'Other cities', color: c.muted, mark: 'circle' }]);
      const sizeKey = document.createElement('p'); sizeKey.className = 'lab-legend-note';
      sizeKey.textContent = `Bubble area = ${vs.name}, yearly mean. Largest bubble ≈ ${kit.fmt(r.domain()[1], 1)} ${kit.unitOf(vs)}.`;
      el.append(lg, sizeKey);
    };

    setPlaying(false);
    describe();
    const stop = kit.responsive(el, draw);
    return () => { clearInterval(timer); opt.playing = false; stop(); };
  },
});
