/** Phase 4 tab: dimensionality reduction (PCA, t-SNE) of city-year profiles. Appended after any earlier tabs. */
import { registerGroup } from '../registry.js';

registerGroup({
  id: 'similarity',
  label: 'Similar profiles',
  blurb: 'Every city-year squeezed from 48 numbers (12 months × 4 variables) down to a 2-D map. PCA keeps straight-line directions you can name; t-SNE keeps who sits next to whom.',
});
