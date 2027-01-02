import { createHooks } from '../../core/hooks.js';

/** The hooks of both composers, plain and rich. */
export const composerHooks = createHooks('message-composer', [
  'banner',
  'attachments',
  'input',
  'placeholder',
  'pill',
  'pill-icon',
  'image',
  'code-block',
  'footer',
  'start',
  'end',
  'draft-links',
  'menu-button',
  'menu-popover',
  'menu',
  'attach',
  'emoji',
  'select',
  'select-menu',
  'toggle',
  'cancel',
  'action',
  'completions',
]);
