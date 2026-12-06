// The viewport edge a panel overlay (a sheet or a drawer) rests against.

import type { OverlaySide } from './overlay-position.js';

/** A viewport edge for a panel; `start` and `end` follow the reading direction. */
export type OverlayEdge = OverlaySide | 'start' | 'end';

/** The physical edge `edge` names in a text of `direction`. */
export function resolveOverlayEdge(edge: OverlayEdge, direction: 'ltr' | 'rtl'): OverlaySide {
  if (edge === 'start') return direction === 'rtl' ? 'right' : 'left';
  if (edge === 'end') return direction === 'rtl' ? 'left' : 'right';
  return edge;
}
