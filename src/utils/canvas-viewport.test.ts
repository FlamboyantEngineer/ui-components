import { describe, expect, it } from 'vitest';
import { fitCanvasViewport, toCanvasPoint, zoomCanvasViewport } from './canvas-viewport.js';

describe('canvas geometry', () => {
  it('UIC-DIAGRAM-CANVAS-3.3 fits bounds in view within the zoom range', () => {
    const bounds = { x: 100, y: 100, width: 400, height: 200 };
    expect(
      fitCanvasViewport({ bounds, size: { width: 200, height: 200 }, zoomRange: [25, 100] }),
    ).toEqual({
      x: -50,
      y: 0,
      zoom: 50,
    });
    expect(
      fitCanvasViewport({ bounds, size: { width: 1000, height: 1000 }, zoomRange: [25, 100] }),
    ).toEqual({
      x: 200,
      y: 300,
      zoom: 100,
    });
  });

  it('UIC-DIAGRAM-CANVAS-3.2 zooms around a screen point and maps screen points to the canvas', () => {
    const viewport = { x: 20, y: 10, zoom: 100 };
    const zoomed = zoomCanvasViewport(viewport, { zoom: 200, at: { x: 120, y: 110 } });
    expect(zoomed).toEqual({ x: -80, y: -90, zoom: 200 });
    expect(toCanvasPoint(viewport, { x: 120, y: 110 })).toEqual({ x: 100, y: 100 });
    expect(toCanvasPoint(zoomed, { x: 120, y: 110 })).toEqual({ x: 100, y: 100 });
  });
});
