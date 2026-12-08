/**
 * Phase 3 tabs. Imported before the Phase 3 chart files so their groups exist when they register.
 */
import { registerGroup } from '../registry.js';

registerGroup({ id: 'multivariate', label: 'Many variables', blurb: 'Three or more variables at once: how dust, fine particles, NO₂ and rain move together across cities and years.' }, 'bivariate');
registerGroup({ id: 'comparison', label: 'Comparisons', blurb: 'The eight cities side by side: who got worse, who improved, and when in the year the air is worst.' }, 'multivariate');
