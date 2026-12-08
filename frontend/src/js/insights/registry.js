/**
 * Insight charts: registry.
 *
 * Each chart module in ./charts calls registerChart({...}) when imported (see ./charts/index.js).
 * Pages pick charts by id and place them where they answer the page's question (see ./index.js).
 *
 * Chart definition:
 *   id        unique kebab-case id (used for the card's DOM id)
 *   title     default card title; pages usually give their own, phrased as the reader's question
 *   question  default one-line description under the title
 *   wide      span the full card grid on wide screens
 *   uses      which page selections affect this chart: subset of ['var', 'city']
 *   render(el, ctx) -> optional cleanup function
 *       el   the chart's body element (empty <div>), already in the DOM
 *       ctx  { d3, rows, vars, regions, state, varOf, regionOf, kit, opts, setTable, setNote }
 */
const charts = new Map();

export function registerChart(def) {
  if (!def?.id || typeof def.render !== 'function') throw new Error('registerChart: id and render() are required');
  charts.set(def.id, { uses: ['var', 'city'], ...def });
}

export const chartById = (id) => charts.get(id);
export const chartIds = () => [...charts.keys()];
