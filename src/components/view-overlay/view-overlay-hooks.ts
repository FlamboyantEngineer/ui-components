// The hooks of the view overlay and the tool card (UIC-VIEW-OVERLAY-1, UIC-VIEW-OVERLAY-3).

import { createHooks } from '../../core/hooks.js';

export const viewOverlayHooks = createHooks('view-overlay', ['view', 'layer', 'cell', 'item']);

export const toolCardHooks = createHooks('tool-card', ['header', 'title', 'close', 'body']);
