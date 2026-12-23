import { createHooks } from '../../core/hooks.js';

/** The hooks of a split tabs surface, shared by its modules. */
export const splitTabsHooks = createHooks('split-tabs', [
  'split',
  'slot',
  'view',
  'group',
  'body',
  'drop-indicator',
  'empty',
]);
