import { describe, expect, it } from 'vitest';
import { resolveOverlayEdge } from './overlay-edge.js';

describe('resolveOverlayEdge', () => {
  it('UIC-DIALOG-8.3 UIC-DRAWER-1.2 resolves start and end by reading direction and keeps physical edges', () => {
    expect(resolveOverlayEdge('start', 'ltr')).toBe('left');
    expect(resolveOverlayEdge('end', 'ltr')).toBe('right');
    expect(resolveOverlayEdge('start', 'rtl')).toBe('right');
    expect(resolveOverlayEdge('end', 'rtl')).toBe('left');
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      expect(resolveOverlayEdge(side, 'rtl')).toBe(side);
    }
  });
});
