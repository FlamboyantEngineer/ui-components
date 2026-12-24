import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { stubViewportSize } from '../../test/diagram-fixtures.js';
import { boxRect } from '../../test/rects.js';
import { useCanvasView } from './use-canvas-view.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useCanvasView', () => {
  it('UIC-DIAGRAM-CANVAS-3.4 reveals a target after a zoom in the same event', () => {
    stubViewportSize(240, 100);
    const onViewportChange = vi.fn();
    const element = document.createElement('div');
    document.body.append(element);
    onTestFinished(() => element.remove());
    const { result } = renderHook(() => useCanvasView({ element, onViewportChange }));
    act(() => {
      result.current.zoomTo(200, { x: 0, y: 0 });
      result.current.reveal({ x: 170, y: 20, width: 20, height: 20 });
    });
    expect(result.current.viewport).toEqual({ x: -156, y: 0, zoom: 200 });
    expect(onViewportChange.mock.calls).toEqual([
      [{ x: 0, y: 0, zoom: 200 }],
      [{ x: -156, y: 0, zoom: 200 }],
    ]);
  });

  it('UIC-DIAGRAM-CANVAS-3.1 UIC-DIAGRAM-CANVAS-3.2 converts client pixels under scaling and limits zoom', () => {
    const element = document.createElement('div');
    Object.defineProperties(element, { offsetWidth: { value: 200 }, offsetHeight: { value: 100 } });
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
      boxRect({ left: 20, top: 10, width: 400, height: 200 }),
    );
    const { result } = renderHook(() => useCanvasView({ element }));
    act(() => result.current.setViewport({ x: 5, y: 10, zoom: 200 }));
    expect(result.current.toContentPoint(110, 110)).toEqual({ x: 20, y: 20 });
    act(() => result.current.zoomBy(10, { x: 45, y: 50 }));
    expect(result.current.viewport.zoom).toBe(400);
    expect(result.current.toContentPoint(110, 110)).toEqual({ x: 20, y: 20 });
    act(() => result.current.zoomTo(0));
    expect(result.current.viewport.zoom).toBe(25);
  });
});
