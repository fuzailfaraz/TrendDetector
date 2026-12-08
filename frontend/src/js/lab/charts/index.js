/**
 * Every Lab chart module is imported here; importing registers it.
 * Later phases: add one import line per new chart file.
 */
import './distribution.js';
import './histogram.js';
import './ecdf.js';
import './scatter.js';
import './correlation.js';
// Phase 3: multivariate and comparison (groups first, so the tabs exist when charts register)
import './groups-phase3.js';
import './bubble.js';
import './pairplot.js';
import './parallel.js';
import './slopegraph.js';
import './multiples.js';
import './trendmatrix.js';
import './calendar.js';

// Phase 4: dimensionality reduction (PCA, t-SNE)
import './groups-phase4.js';
import './scree.js';
import './loadings.js';
import './biplot.js';
import './tsne.js';

import './honest-window.js';   // Phase 5: adds the "Honest charts" tab
