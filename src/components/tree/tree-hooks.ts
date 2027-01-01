import { createHooks } from '../../core/hooks.js';

/** The hook classes every module of the tree writes (specs/TREE.md). */
export const treeHooks = createHooks('tree', [
  'section',
  'section-header',
  'item',
  'drag-handle',
  'expand',
  'expand-spacer',
  'leading-actions',
  'checkbox',
  'state-mark',
  'icon',
  'label',
  'new-mark',
  'rename-input',
  'rename-error',
  'draft-buttons',
  'meta',
  'load-error',
  'status',
  'actions',
  'drop-indicator',
  'loader',
  'empty',
]);
