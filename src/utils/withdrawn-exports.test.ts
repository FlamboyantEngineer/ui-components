import { describe, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-namespace -- looks for names the module must not export
import * as utils from './index.js';

describe('withdrawn helpers of /utils', () => {
  it('UIC-OVERLAY-POSITION-1.1 UIC-OVERLAY-POSITION-1.2 UIC-OVERLAY-POSITION-1.3 UIC-OVERLAY-POSITION-1.4 UIC-OVERLAY-POSITION-1.6 UIC-OVERLAY-POSITION-1.7 UIC-OVERLAY-POSITION-1.8 UIC-OVERLAY-POSITION-2.1 UIC-OVERLAY-POSITION-2.2 leaves placing an overlay to React Aria', () => {
    expect(utils).not.toHaveProperty('resolveOverlayPlacement');
    expect(utils).not.toHaveProperty('createOverlayPointRect');
  });

  it('UIC-OVERLAY-POSITION-3.1 UIC-OVERLAY-POSITION-3.3 UIC-OVERLAY-POSITION-3.4 leaves measuring an overlay to React Aria', () => {
    expect(utils).not.toHaveProperty('getOverlayBoundary');
    expect(utils).not.toHaveProperty('resolveOverlayGeometry');
    expect(utils).not.toHaveProperty('isSameOverlayGeometry');
  });

  it('UIC-DIAGRAM-CANVAS-3.6 offers no canvas for a drawing the host renders', () => {
    expect(utils).not.toHaveProperty('useCanvasViewport');
  });

  it('UIC-PATH-FORMAT-1.3 UIC-PATH-FORMAT-1.4 formats a path only from its labels', () => {
    expect(utils).toHaveProperty('formatPath');
    expect(utils).not.toHaveProperty('formatFolderPath');
  });
});
