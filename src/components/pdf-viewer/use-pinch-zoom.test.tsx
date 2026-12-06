import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createEngine, renderReady } from '../../../test/pdf-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';

describe('PdfViewer pinch zoom', () => {
  it('UIC-PDF-VIEWER-3.6 scales the pages with a pinch, zooms when it ends and scrolls with a drag', async () => {
    const engine = createEngine();
    const onZoomChange = vi.fn();
    const { container, unmount } = await renderReady({ defaultZoom: 100, onZoomChange }, engine);
    const options = engine.touch.options;
    if (!options) throw new Error('no touch manager');
    expect(options.container).toBe(screen.getByRole('document'));
    const column = requireDefined(container.querySelector<HTMLElement>('.ui-pdf-viewer__pages'));

    act(() => options.onPinching([30, 40], 100, 150));
    expect(column.style.transform).toBe('scale(1.5)');
    expect(column.style.transformOrigin).toBe('30px 40px');
    act(() => options.onPinching([30, 40], 150, 300));
    expect(column.style.transform).toBe('scale(3)');
    expect(onZoomChange).toHaveBeenLastCalledWith(100, 100);
    act(() => options.onPinchEnd());
    expect(onZoomChange).toHaveBeenLastCalledWith(300, 300);
    expect(column.style.transform).toBe('');

    act(() => {
      options.onPinching([0, 0], 100, 2000);
      options.onPinchEnd();
    });
    expect(onZoomChange).toHaveBeenLastCalledWith(1000, 1000);
    act(() => {
      options.onPinching([0, 0], 0, 150);
      options.onPinchEnd();
    });
    expect(onZoomChange).toHaveBeenLastCalledWith(1000, 1000);

    const scroller = screen.getByRole('document');
    scroller.scrollTop = 200;
    act(() => options.onPanning(0, 50));
    expect(scroller.scrollTop).toBe(150);

    const manager = engine.touchManagers[0];
    unmount();
    await waitFor(() => expect(manager?.destroy).toHaveBeenCalled());
    expect(options.signal.aborted).toBe(true);
  });

  it('UIC-PDF-VIEWER-3.6 drops an interrupted pinch and ignores callbacks from the closed document', async () => {
    const engine = createEngine();
    const onZoomChange = vi.fn();
    const view = await renderReady({ defaultZoom: 100, onZoomChange }, engine);
    const options = requireDefined(engine.touch.options);
    const column = requireDefined(
      view.container.querySelector<HTMLElement>('.ui-pdf-viewer__pages'),
    );
    const scroller = screen.getByRole('document');
    scroller.scrollTop = 100;
    act(() => options.onPinching([30, 40], 100, 200));
    expect(column.style.transform).toBe('scale(2)');
    view.update({ source: null, defaultZoom: 100, onZoomChange });
    expect(options.signal.aborted).toBe(true);
    expect(column.style.transform).toBe('');
    expect(column.style.transformOrigin).toBe('');
    scroller.scrollTop = 100;
    act(() => {
      options.onPinching([30, 40], 100, 300);
      options.onPinchEnd();
      options.onPanning(0, 20);
    });
    expect(column.style.transform).toBe('');
    expect(scroller.scrollTop).toBe(100);
    expect(onZoomChange).toHaveBeenLastCalledWith(100, 100);

    view.update({ source: '/files/Next.pdf', defaultZoom: 100, onZoomChange });
    await waitFor(() => expect(engine.touch.options).not.toBe(options));
    const next = requireDefined(engine.touch.options);
    act(() => {
      next.onPinching([30, 40], 100, 150);
      next.onPinchEnd();
    });
    expect(onZoomChange).toHaveBeenLastCalledWith(150, 150);
    act(() => next.onPinching([30, 40], 100, 200));
    const nextColumn = requireDefined(
      view.container.querySelector<HTMLElement>('.ui-pdf-viewer__pages'),
    );
    view.unmount();
    expect(nextColumn.style.transform).toBe('');
    expect(nextColumn.style.transformOrigin).toBe('');
  });
});

it('UIC-PDF-VIEWER-3.7 clamps the transient and committed pinch to the caller endpoints', async () => {
  const engine = createEngine();
  const onZoomChange = vi.fn();
  const { container } = await renderReady(
    { defaultZoom: 100, zoomLevels: [25, 100, 200, 400], onZoomChange },
    engine,
  );
  const options = requireDefined(engine.touch.options);
  const column = requireDefined(container.querySelector<HTMLElement>('.ui-pdf-viewer__pages'));
  act(() => options.onPinching([0, 0], 100, 10_000));
  expect(column.style.transform).toBe('scale(4)');
  act(() => options.onPinchEnd());
  expect(onZoomChange).toHaveBeenLastCalledWith(400, 400);
  act(() => {
    options.onPinching([0, 0], 10_000, 1);
    options.onPinchEnd();
  });
  expect(onZoomChange).toHaveBeenLastCalledWith(25, 25);
});
