import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubViewportSize } from '../../test/diagram-fixtures.js';
import { boxRect } from '../../test/rects.js';
import { Button } from '../components/button/button.js';
import { Popover, PopoverTrigger } from '../components/popover/popover.js';
import { type CanvasViewportOptions, useCanvasViewport } from './use-canvas-viewport.js';

const origin = { x: 0, y: 0, zoom: 100 };

function Drawing(props: CanvasViewportOptions) {
  const { viewportProps, viewport, size } = useCanvasViewport(props);
  return (
    <>
      <div {...viewportProps} aria-label="Drawing">
        <button type="button">Marker</button>
      </div>
      <output aria-label="View">{[viewport.x, viewport.y, viewport.zoom].join(',')}</output>
      <output aria-label="Size">{size ? `${size.width} × ${size.height}` : 'unknown'}</output>
    </>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useCanvasViewport', () => {
  it('UIC-DIAGRAM-CANVAS-3.6 fits the initial bounds once and keeps the transform through a refresh', async () => {
    stubViewportSize(400, 300);
    const user = userEvent.setup();
    const bounds = { x: 0, y: 0, width: 200, height: 100 };
    const { rerender } = render(<Drawing bounds={bounds} />);
    const view = screen.getByLabelText('View');
    expect(screen.getByLabelText('Size')).toHaveTextContent('400 × 300');
    expect(view).toHaveTextContent('100,100,100');
    const frame = screen.getByRole('group', { name: 'Drawing' });
    expect(frame.style.touchAction).toBe('none');
    await user.tab();
    await user.keyboard('{ArrowRight}+');
    expect(view).toHaveTextContent('35,87.5,125');
    rerender(<Drawing bounds={{ ...bounds, x: 10 }} />);
    expect(view).toHaveTextContent('35,87.5,125');
    await user.keyboard('0');
    expect(view).toHaveTextContent('68,100,100');
    await user.keyboard('{Home}');
    expect(view).toHaveTextContent('90,100,100');
  });

  it('UIC-DIAGRAM-CANVAS-3.6 UIC-DIAGRAM-CANVAS-3.4 reveals a target after a zoom in the same event', () => {
    stubViewportSize(240, 100);
    const onViewportChange = vi.fn();
    const { result } = renderHook(() => useCanvasViewport({ onViewportChange }));
    render(<div {...result.current.viewportProps} aria-label="Drawing" />);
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

  it('UIC-DIAGRAM-CANVAS-3.6 requests controlled zoom around the pointer and leaves child keys alone', async () => {
    const user = userEvent.setup();
    const onViewportChange = vi.fn();
    const { rerender } = render(<Drawing viewport={origin} onViewportChange={onViewportChange} />);
    const frame = screen.getByRole('group', { name: 'Drawing' });
    await user.click(screen.getByRole('button', { name: 'Marker' }));
    await user.keyboard('{ArrowRight}+');
    expect(onViewportChange).not.toHaveBeenCalled();
    expect(fireEvent.wheel(frame, { ctrlKey: true, deltaY: -300, clientX: 60, clientY: 80 })).toBe(
      false,
    );
    const next = { x: -60, y: -80, zoom: 200 };
    expect(onViewportChange).toHaveBeenLastCalledWith(next);
    expect(screen.getByLabelText('View')).toHaveTextContent('0,0,100');
    rerender(<Drawing viewport={next} onViewportChange={onViewportChange} zoomsOnWheel />);
    expect(screen.getByLabelText('View')).toHaveTextContent('-60,-80,200');
    fireEvent.wheel(frame, { deltaY: 300, clientX: 60, clientY: 80 });
    expect(onViewportChange).toHaveBeenLastCalledWith(origin);
  });

  it('UIC-DIAGRAM-CANVAS-3.6 UIC-DRAG-INTERACTIONS-1.1 pans with the chosen mouse button and keeps touch panning', async () => {
    const user = userEvent.setup();
    render(<Drawing defaultViewport={{ ...origin, x: 10 }} panButton={1} />);
    const frame = screen.getByRole('group', { name: 'Drawing' });
    const view = screen.getByLabelText('View');
    const drag = (button: string, target: HTMLElement) =>
      user.pointer([
        { keys: `[${button}>]`, target, coords: { x: 10, y: 30 } },
        { pointerName: button === 'TouchA' ? 'TouchA' : 'mouse', target, coords: { x: 20, y: 15 } },
        { keys: `[/${button}]` },
      ]);
    await drag('MouseLeft', frame);
    await drag('MouseMiddle', screen.getByRole('button', { name: 'Marker' }));
    expect(view).toHaveTextContent('10,0,100');
    await drag('MouseMiddle', frame);
    expect(view).toHaveTextContent('20,-15,100');
    await drag('TouchA', frame);
    expect(view).toHaveTextContent('30,-30,100');
  });

  it('UIC-DIAGRAM-CANVAS-3.6 converts client pixels under scaling, limits zoom and restores a saved transform', () => {
    const { result } = renderHook(() => useCanvasViewport());
    const frame = document.createElement('div');
    Object.defineProperties(frame, { offsetWidth: { value: 200 }, offsetHeight: { value: 100 } });
    vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue(
      boxRect({ left: 20, top: 10, width: 400, height: 200 }),
    );
    act(() => {
      result.current.viewportProps.ref(frame);
    });
    act(() => result.current.setViewport({ x: 5, y: 10, zoom: 200 }));
    expect(result.current.toContentPoint(110, 110)).toEqual({ x: 20, y: 20 });
    act(() => result.current.zoomBy(10, { x: 45, y: 50 }));
    expect(result.current.viewport.zoom).toBe(400);
    expect(result.current.toContentPoint(110, 110)).toEqual({ x: 20, y: 20 });
    act(() => result.current.zoomTo(0));
    expect(result.current.viewport.zoom).toBe(25);
    act(() => result.current.setViewport(origin));
    act(() => result.current.fit());
    expect(result.current.viewport).toEqual(origin);
  });

  it('UIC-DIAGRAM-CANVAS-3.6 leaves presses in a popover opened from the drawing alone', async () => {
    const user = userEvent.setup();
    const onViewportChange = vi.fn();
    function Board() {
      const { viewportProps } = useCanvasViewport({ defaultViewport: origin, onViewportChange });
      return (
        <div {...viewportProps} aria-label="Drawing">
          <PopoverTrigger>
            <Button>Details</Button>
            <Popover title="Details">
              <input aria-label="Note" />
            </Popover>
          </PopoverTrigger>
        </div>
      );
    }
    render(<Board />);
    await user.click(screen.getByRole('button', { name: 'Details' }));
    const note = await screen.findByRole('textbox', { name: 'Note' });
    await user.click(note);
    expect(note).toHaveFocus();
    await user.pointer([
      { keys: '[MouseLeft>]', target: note, coords: { clientX: 10, clientY: 10 } },
      { target: note, coords: { clientX: 60, clientY: 10 } },
      { keys: '[/MouseLeft]' },
    ]);
    expect(onViewportChange).not.toHaveBeenCalled();
  });
});
