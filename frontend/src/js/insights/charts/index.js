/**
 * Every insight chart module is imported here; importing registers it.
 */
// one variable, every city
import './distribution.js';
import './ecdf.js';
import './slopegraph.js';
import './trendmatrix.js';
import './calendar.js';
// several variables, one city
import './scatter.js';
import './correlation.js';
import './bubble.js';
import './parallel.js';
// cities with similar air profiles (PCA, t-SNE)
import './scree.js';
import './loadings.js';
import './biplot.js';
import './tsne.js';
// short window vs full record
import './honest-window.js';
