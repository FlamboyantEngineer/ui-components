// The completion list's hook classes: its popover, listbox, groups, options and the parts around them.

import { createHooks } from '../../core/hooks.js';

/** The completion list's hooks, which its options share. */
export const completionListHooks = createHooks('completion-list', [
  'listbox',
  'group',
  'group-header',
  'option',
  'window',
  'icon',
  'label',
  'description',
  'documentation',
  'empty',
  'footer',
]);
