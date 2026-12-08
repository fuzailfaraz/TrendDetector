/**
 * PCA loadings heatmap: variable × month for one component, diverging colour centred on 0.
 * This is how the components get their names ("overall pollution", "wet vs dry").
 * Course topic: dimensionality reduction (PCA), colour schemes.
 */
import { registerChart } from '../registry.js';
import { withDimred } from '../dimred.js';

const opt = { pc: 0 };

registerChart({
  id: 'pca-loadings',
  group: 'similarity',
  order: 20,
  title: 'What does each component measure?',
  question: 'Loadings heatmap: how strongly each variable-month pulls on the chosen principal component (−1 to +1).',
  uses: [],
  render(el, ctx) {
    const { d3, kit, opts, setNote, setTable } = ctx;
    return withDimred(el, ctx, (data) => {
      const V = data.meta.vars, M = data.meta.months, ev = data.pca.explained;
      let lastW = 0;
      opts.replaceChildren(kit.segmented('Component', [0, 1, 2, 3].map((i) => [i, `PC${i + 1} (${kit.pct(ev[i])})`]), opt.pc, (v) => { opt.pc = v; update(); }));
      const cells = () => data.features.map((f, i) => ({ ...f, vi: V.findIndex((v) => v.id === f.var), l: data.pca.loadings[i][opt.pc] }));
      const update = () => {
        const cs = cells(), k = opt.pc;
        const byVar = V.map((v, vi) => ({ v, mean: d3.mean(cs.filter((c) => c.vi === vi), (c) => c.l) }));
        const top = [...cs].sort((a, b) => Math.abs(b.l) - Math.abs(a.l)).slice(0, 3);
        const txt = k === 0
          ? `Almost every PM2.5, AOD and NO₂ month loads strongly positive, and rainfall barely loads (average ${kit.fmtR(byVar[2].mean)}). A city-year scores high on PC1 when it is <strong>dirtier in every month</strong>, not just in winter.`
          : k === 1
            ? `Rainfall months load negative (average ${kit.fmtR(byVar[2].mean)}) while spring PM2.5 (Apr–May, the dust season) loads positive. High PC2 means a <strong>dry, dusty year</strong>; low PC2 a wetter one.`
            : `PC${k + 1} explains only ${kit.pct(ev[k])} of the variation. Its strongest features are ${top.map((t) => `${t.label} (${kit.fmtR(t.l)})`).join(', ')}; small components like this are easy to over-read.`;
        setNote(`<p>PC${k + 1}: ${txt} A loading is the correlation between a standardized feature and the component.</p>`);
        setTable({ caption: `PC${k + 1} loadings (correlation of each standardized feature with the component)`, columns: [
          { key: 'v', label: 'Variable' }, ...M.map((m) => ({ key: m, label: m, num: 1 }))],
        rows: V.map((v, vi) => ({ v: v.name, ...Object.fromEntries(M.map((m, mi) => [m, kit.fmtR(cs.find((c) => c.vi === vi && c.month === mi + 1).l)])) })) });
        if (lastW) draw(lastW);
      };

      const draw = (width) => {
        lastW = width;
        el.style.minHeight = '0';
        const c = kit.colors(), cs = cells();
        const color = d3.scaleLinear().domain([-1, 0, 1]).range([c.divNeg, c.divMid, c.divPos]).interpolate(d3.interpolateLab).clamp(true);
        const lab = 64, cw = Math.max(18, (width - lab) / 12), ch = Math.min(46, Math.max(30, cw * 0.85)), top = 18;
        const height = top + ch * V.length + 4;
        const { svg } = kit.frame(d3, el, { width, height, margin: { t: 0, r: 0, b: 0, l: 0 }, label: `Heatmap of PC${opt.pc + 1} loadings by variable and month` });
        V.forEach((v, vi) => svg.append('text').attr('class', 'lab-cell-label').attr('x', lab - 6).attr('y', top + vi * ch + ch / 2 + 4).attr('text-anchor', 'end').text(v.name));
        M.forEach((m, mi) => svg.append('text').attr('class', 'lab-cell-label').attr('x', lab + mi * cw + cw / 2).attr('y', 12).attr('text-anchor', 'middle').text(cw < 30 ? m[0] : m));
        const cg = svg.append('g').attr('transform', `translate(${lab},${top})`).selectAll('g').data(cs).join('g')
          .attr('transform', (d) => `translate(${(d.month - 1) * cw},${d.vi * ch})`);
        cg.append('rect').attr('x', 1).attr('y', 1).attr('width', cw - 2).attr('height', ch - 2).attr('rx', 3).attr('fill', (d) => color(d.l));
        if (cw >= 34) cg.filter((d) => Math.abs(d.l) >= 0.5).append('text').attr('class', 'lab-cell-value').attr('x', cw / 2).attr('y', ch / 2 + 4)
          .attr('text-anchor', 'middle').attr('fill', c.text).style('font-size', '11px').text((d) => kit.fmtR(d.l).replace(/^(−?)0\./, '$1.'));
        cg.append('rect').attr('class', 'lab-hit').attr('width', cw).attr('height', ch).attr('tabindex', 0).attr('role', 'img')
          .attr('aria-label', (d) => `${d.label}: loading ${kit.fmtR(d.l)} on PC${opt.pc + 1}`)
          .on('pointerenter pointermove', (e, d) => tip(e, d)).on('pointerleave blur', kit.hideTip)
          .on('focus', function (e, d) { tip(kit.focusPoint(this), d); });
        const tip = (pt, d) => kit.showTip(pt, { title: d.label, rows: [{ value: kit.fmtR(d.l), label: `loading on PC${opt.pc + 1}` }],
          foot: Math.abs(d.l) < 0.3 ? 'Barely part of this component' : `${d.l > 0 ? 'Higher' : 'Lower'} ${d.label} → higher PC${opt.pc + 1} score` });

        const lg = document.createElement('div'); lg.className = 'lab-div-legend';
        lg.innerHTML = '<span class="num">−1</span><i aria-hidden="true"></i><span class="num">0</span><i aria-hidden="true"></i><span class="num">+1</span><small>pulls the score down · no pull · pulls the score up</small>';
        lg.querySelectorAll('i')[0].style.background = `linear-gradient(90deg, ${color(-1)}, ${color(0)})`;
        lg.querySelectorAll('i')[1].style.background = `linear-gradient(90deg, ${color(0)}, ${color(1)})`;
        el.appendChild(lg);
      };
      update();
      const stop = kit.responsive(el, draw);
      return stop;
    });
  },
});
