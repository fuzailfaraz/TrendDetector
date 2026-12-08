/**
 * PCA scree plot: share of variance per component (bars) and running total (line), one % axis.
 * Course topic: dimensionality reduction (PCA).
 */
import { registerChart } from '../registry.js';
import { withDimred } from '../dimred.js';

const K = 10;

registerChart({
  id: 'pca-scree',
  group: 'similarity',
  order: 10,
  title: 'How many dimensions does the data really have?',
  question: 'PCA scree plot: the share of variation each principal component explains, and the running total.',
  uses: [],
  render(el, ctx) {
    const { d3, kit, setNote, setTable } = ctx;
    return withDimred(el, ctx, (data) => {
      const ev = data.pca.explained.slice(0, K), eig = data.pca.eigenvalues;
      const cum = d3.cumsum(ev), items = ev.map((e, i) => ({ i, pc: `PC${i + 1}`, e, cum: cum[i], eig: eig[i] }));
      const kaiser = eig.filter((x) => x > 1).length;
      setNote(`<p><strong>PC1 explains ${kit.pct(ev[0])}</strong> of the variation between the ${data.meta.n} city-years and PC2 another ${kit.pct(ev[1])}, so the 2-D biplot below keeps <strong>${kit.pct(cum[1])}</strong>. The bars drop sharply after PC2 (the “elbow”): PC3 adds only ${kit.pct(ev[2])}. About ${kit.pct(1 - cum[1])} of the variation is not on the biplot. The dashed line is one feature's fair share (1/${data.meta.n_features}); the Kaiser rule (eigenvalue > 1) would keep ${kaiser} components.</p>`);
      setTable({ caption: `PCA on ${data.meta.n} city-years × ${data.meta.n_features} standardized features`, columns: [
        { key: 'pc', label: 'Component' }, { key: 'e', label: 'Variance explained', num: 1 }, { key: 'cum', label: 'Cumulative', num: 1 }, { key: 'eig', label: 'Eigenvalue', num: 1 }],
      rows: items.map((d) => ({ pc: d.pc, e: `${(d.e * 100).toFixed(1)}%`, cum: `${(d.cum * 100).toFixed(1)}%`, eig: kit.fmt(d.eig, 2) })) });

      return kit.responsive(el, (width) => {
        const c = kit.colors(), height = Math.max(260, Math.min(340, width * 0.6));
        const margin = { t: 18, r: 16, b: 40, l: 48 };
        const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `Scree plot: PC1 ${kit.pct(ev[0])}, PC2 ${kit.pct(ev[1])}, cumulative ${kit.pct(cum[1])} after two components` });
        const x = d3.scaleBand().domain(items.map((d) => d.pc)).range([0, iw]).padding(0.28);
        const y = d3.scaleLinear().domain([0, 1]).range([ih, 0]);
        kit.axis(g.append('g'), d3.axisLeft(y).ticks(5, '.0%').tickSize(0).tickPadding(8), { grid: { attr: 'x2', len: iw }, keepDomain: false });
        kit.axis(g.append('g').attr('transform', `translate(0,${ih})`), d3.axisBottom(x).tickSizeOuter(0));
        kit.axisTitle(g, 'Share of total variance', { x: -38, y: ih / 2, rotate: true });

        const fair = 1 / data.meta.n_features;
        g.append('line').attr('class', 'lab-ref').attr('x1', 0).attr('x2', iw).attr('y1', y(fair)).attr('y2', y(fair)).attr('stroke', c.ref);
        // bars: rounded data end, square at the baseline
        const bw = x.bandwidth(), rr = Math.min(4, bw / 2);
        g.append('g').selectAll('path').data(items).join('path').attr('fill', c.series)
          .attr('d', (d) => { const x0 = x(d.pc), y0 = y(d.e), h = ih - y0, r = Math.min(rr, h);
            return `M${x0},${ih}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${ih}Z`; });
        const line = d3.line().x((d) => x(d.pc) + bw / 2).y((d) => y(d.cum));
        g.append('path').attr('d', line(items)).attr('fill', 'none').attr('stroke', c.text).attr('stroke-width', 2);
        g.append('g').selectAll('circle').data(items).join('circle').attr('cx', (d) => x(d.pc) + bw / 2).attr('cy', (d) => y(d.cum)).attr('r', 4)
          .attr('fill', c.text).attr('stroke', c.surface).attr('stroke-width', 2);
        // selective direct labels: the first two bars and the running total after PC2
        items.slice(0, 2).forEach((d) => g.append('text').attr('class', 'lab-direct').attr('fill', c.surface).attr('x', x(d.pc) + bw / 2).attr('y', y(d.e) + 16).attr('text-anchor', 'middle').text(kit.pct(d.e)));
        g.append('text').attr('class', 'lab-direct').attr('x', x('PC2') + bw / 2 + 10).attr('y', y(cum[1]) + 16).text(`${kit.pct(cum[1])} in 2-D`);
        g.append('text').attr('class', 'lab-ref-label').attr('x', iw).attr('y', y(fair) - 5).attr('text-anchor', 'end').text('one feature’s share');

        // hover: the whole column is the target
        g.append('g').selectAll('rect').data(items).join('rect').attr('class', 'lab-hit').attr('x', (d) => x(d.pc) - (x.step() - bw) / 2).attr('width', x.step()).attr('height', ih)
          .attr('tabindex', 0).attr('role', 'img').attr('aria-label', (d) => `${d.pc}: ${kit.pct(d.e)} of variance, ${kit.pct(d.cum)} cumulative`)
          .on('pointerenter pointermove', (e, d) => tip(e, d)).on('pointerleave blur', kit.hideTip)
          .on('focus', function (e, d) { tip(kit.focusPoint(this), d); });
        const tip = (pt, d) => kit.showTip(pt, { title: d.pc, rows: [
          { value: `${(d.e * 100).toFixed(1)}%`, label: 'of the variance', color: c.series },
          { value: `${(d.cum * 100).toFixed(1)}%`, label: `PC1–${d.pc} together`, color: c.text },
          { value: kit.fmt(d.eig, 2), label: 'eigenvalue', dim: true }] });

        el.appendChild(kit.legend([{ id: 'e', label: 'Each component', color: c.series, mark: 'rect' }, { id: 'c', label: 'Running total', color: c.text, mark: 'line' }], { label: 'Legend' }));
      });
    });
  },
});
