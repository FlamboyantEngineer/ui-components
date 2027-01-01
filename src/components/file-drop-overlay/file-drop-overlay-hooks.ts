// The hooks of the window drop overlay (UIC-FILE-DROP-OVERLAY-1).

import { createHooks } from '../../core/hooks.js';

export const fileDropOverlayHooks = createHooks('file-drop-overlay', [
  'panel',
  'icon',
  'message',
  'description',
]);
