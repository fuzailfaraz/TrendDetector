/**
 * t-SNE map of the 160 city-years, at four perplexities, with the PCA map's trustworthiness for comparison.
 * Hovering a dot draws lines to its 3 nearest city-years in the full 48-D space, so readers can check what the map keeps.
 * Course topic: dimensionality reduction (t-SNE), and its limits.
 */
import { registerChart } from '../registry.js';
import { withDimred, groupIndex, groupSymbols, cityLabels, groupLegendItems, pointTip } from '../dimred.js';

const opt = { p: '30' };

registerChart({
  id: 'tsne-map',
  group: 'similarity',
  order: 40,
  wide: true,
  title: 'Do natural groups appear that PCA cannot separate?',
  question: 't-SNE map of city-year profiles. t-SNE keeps neighbours together but bends distances, so read clusters, not gaps. Try each perplexity: what stays the same is real.',
  uses: ['city'],
  render(el, ctx) {
    const { d3, kit, state, regionOf, opts, setNote, setTable } = ctx;
    return withDimred(el, ctx, (data) => {
      const P = data.points, city = regionOf(state.city), T = data.trustworthiness, per = data.tsne.perplexities.map(String);
      let lastW = 0;
      opts.replaceChildren(kit.segmented('Perplexity (neighbourhood size)', per.map((p) => [p, `Perplexity ${p}`]), opt.p, (p) => { opt.p = p; update(); }));
      setTable({ caption: `How well each 2-D map keeps every city-year's ${data.meta.k_neighbours} nearest neighbours from the 48-D space (trustworthiness, 1 = perfect)`, columns: [
        { key: 'm', label: 'Map' }, { key: 't', label: 'Trustworthiness', num: 1 }, { key: 'kl', label: 't-SNE KL divergence', num: 1 }],
      rows: [{ m: 'PCA (PC1 × PC2)', t: kit.fmt(T.pca, 3), kl: '—' }, ...per.map((p) => ({ m: `t-SNE, perplexity ${p}`, t: kit.fmt(T[`tsne${p}`], 3), kl: kit.fmt(data.tsne.kl[p], 3) }))] });

      const update = () => {
        setNote(`<p>t-SNE finds <strong>regional islands, not one island per city</strong>: Faisalabad and Multan merge, Islamabad and Peshawar merge, Karachi and Hyderabad sit together, and Quetta is always alone. Lahore splits from the other Punjab cities only at perplexity 5. This holds at every perplexity; <strong>where the islands sit and how far apart they are changes</strong>, so those carry no meaning. Neighbours on this map are more often true neighbours than on the PCA map (trustworthiness ${kit.fmt(T[`tsne${opt.p}`], 3)} at perplexity ${opt.p} vs ${kit.fmt(T.pca, 3)} for PCA, where 1 means every map neighbour is a real one), but unlike PCA its axes and distances mean nothing. Settings: ${data.tsne.settings}.</p>`);
        if (lastW) draw(lastW);
      };

      const draw = (width) => {
        lastW = width;
        const c = kit.colors(), sym = groupSymbols(d3), key = opt.p;
        const height = Math.max(360, Math.min(520, width * 0.55));
        const margin = { t: 14, r: 14, b: 14, l: 14 };
        const { g, iw, ih } = kit.frame(d3, el, { width, height, margin, label: `t-SNE map of ${P.length} city-years at perplexity ${key}, coloured by region` });
        // t-SNE coordinates have no units, so each axis simply fills the box
        const sx = d3.scaleLinear().domain(d3.extent(P, (d) => d.tsne[key][0])).range([8, iw - 8]);
        const sy = d3.scaleLinear().domain(d3.extent(P, (d) => d.tsne[key][1])).range([ih - 10, 10]);
        const x = (d) => sx(d.tsne[key][0]), y = (d) => sy(d.tsne[key][1]);
        g.append('rect').attr('width', iw).attr('height', ih).attr('fill', 'none').attr('stroke', c.grid).attr('rx', 6);

        const fp = P.filter((d) => d.city === city.id);
        const nnLayer = g.append('g');
        g.append('g').selectAll('path').data(P).join('path')
          .attr('transform', (d) => `translate(${x(d)},${y(d)})`).attr('d', (d) => d3.symbol(sym[groupIndex(data, d.group)], d.city === city.id ? 70 : 52)())
          .attr('fill', (d) => c.group[groupIndex(data, d.group)]).attr('fill-opacity', 0.85)
          .attr('stroke', (d) => (d.city === city.id ? c.text : c.surface)).attr('stroke-width', (d) => (d.city === city.id ? 1.5 : 1));
        cityLabels(g, P, x, y);

        const del = d3.Delaunay.from(P, x, y);
        const ring = g.append('circle').attr('r', 8).attr('fill', 'none').attr('stroke', c.text).attr('stroke-width', 2).style('display', 'none');
        const clear = () => { ring.style('display', 'none'); nnLayer.selectAll('*').remove(); kit.hideTip(); };
        g.append('rect').attr('class', 'lab-hit').attr('width', iw).attr('height', ih)
          .on('pointermove', (e) => {
            const [px, py] = d3.pointer(e), d = P[del.find(px, py)];
            if (!d || Math.hypot(x(d) - px, y(d) - py) > 40) return clear();
            ring.attr('cx', x(d)).attr('cy', y(d)).style('display', null);
            nnLayer.selectAll('line').data(d.nn.map((j) => P[j])).join('line').attr('x1', x(d)).attr('y1', y(d))
              .attr('x2', x).attr('y2', y).attr('stroke', c.text).attr('stroke-width', 1.25).attr('stroke-dasharray', '3 3');
            kit.showTip(e, pointTip(data, d));
          })
          .on('pointerleave', clear);

        el.appendChild(kit.legend(groupLegendItems(data, c), { label: 'Regions' }));
        const note = document.createElement('p'); note.className = 'lab-legend-note';
        note.textContent = `Outlined dots: ${city.name} (${fp.length} years). No axes: t-SNE positions have no units. Dashed lines on hover: nearest city-years in all 48 dimensions.`;
        el.appendChild(note);
      };
      update();
      return kit.responsive(el, draw);
    });
  },
});
