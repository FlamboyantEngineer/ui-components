import { createHooks } from '../../core/hooks.js';

/** The hook classes every module of the color-field family writes (specs/COLOR-FIELD.md). */
export const colorFieldHooks = createHooks('color-field', [
  'alpha-value',
  'alpha-fill',
  'eye-dropper',
  'format',
  'channels',
  'hex',
  'channel',
  'channel-label',
  'input',
  'trigger',
  'swatch',
  'value',
  'group',
  'entry',
  'popover',
  'dialog',
  'area',
  'slider',
  'wheel',
  'wheel-track',
  'track',
  'thumb',
  'swatches',
  'clear',
]);
