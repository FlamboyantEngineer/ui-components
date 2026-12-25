import { createHooks } from '../../core/hooks.js';

/** The hook classes of the character grid's parts. */
export const characterGridHooks = createHooks('character-grid', [
  'search',
  'grid',
  'section',
  'heading',
  'cell',
  'message',
  'preview',
  'preview-char',
  'preview-name',
  'preview-code',
]);
