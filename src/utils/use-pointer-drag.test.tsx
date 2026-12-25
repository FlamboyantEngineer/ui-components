import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createPortal } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { capturePointer } from './pointer-drag.js';
import { requireDefined } from './require-defined.js';
import { usePointerDrag } from './use-pointer-drag.js';

interface GestureProps {
  isDisabled?: boolean | undefined;
  resetKey?: unknown;
  cancelsOnEscape?: (() => boolean) | undefined;
  onCancel?: ((state: { x: number }) => void) | undefined;
  onStart?: ((id: number) => void) | undefined;
  onMove: (delta: number) => void;
  onEnd: (isCancelled: boolean) => void;
  capture?: boolean | undefined;
  accepts?: boolean | undefined;
}

function Gesture({
  onStart,
  onMove,
  onEnd,
  capture = true,
  accepts = true,
  isDisabled,
  resetKey,
  cancelsOnEscape,
  onCancel,
}: GestureProps) {
  const handlers = usePointerDrag<HTMLButtonElement, { x: number }>({
    isDisabled,
    resetKey,
    cancelsOnEscape,
    onCancel,
    capture,
    onStart: (event) => {
      onStart?.(event.pointerId);
      return accepts ? { x: event.clientX } : null;
    },
    onMove: (event, start) => {
      if (!capture) capturePointer(event);
      onMove(event.clientX - start.x);
    },
    onEnd: (_event, _start, isCancelled) => onEnd(isCancelled),
  });
  return (
    <button type="button" {...handlers}>
      <span>Move</span>
    </button>
  );
}

function observeCapture(element: Element) {
  const pointers = new Set<number>();
  const capture = vi.fn((id: number) => pointers.add(id));
  const release = vi.fn((id: number) => pointers.delete(id));
  Object.defineProperties(element, {
    setPointerCapture: { configurable: true, value: capture },
    hasPointerCapture: { configurable: true, value: (id: number) => pointers.has(id) },
    releasePointerCapture: { configurable: true, value: release },
  });
  return { capture, release };
}

describe('usePointerDrag', () => {
  it('UIC-DRAG-INTERACTIONS-1.7 abandons a drag on Escape, which reaches nothing else', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const onCancel = vi.fn();
    const onKeyDown = vi.fn();
    document.body.addEventListener('keydown', onKeyDown);
    const gesture = (isDragging: boolean) => (
      <Gesture cancelsOnEscape={() => isDragging} {...{ onMove, onEnd, onCancel }} />
    );
    const { rerender } = render(gesture(false));
    const button = screen.getByRole('button', { name: 'Move' });
    const { release } = observeCapture(button);
    await user.pointer({ keys: '[MouseLeft>]', target: button, coords: { x: 10, y: 10 } });
    // Still a press: Escape belongs to the page.
    await user.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    rerender(gesture(true));
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledExactlyOnceWith({ x: 10 });
    expect(release).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    // The drag is over: the next Escape is the page's, and the release ends nothing.
    await user.keyboard('{Escape}');
    expect(onKeyDown).toHaveBeenCalledTimes(2);
    await user.pointer([{ coords: { x: 30, y: 10 } }, { keys: '[/MouseLeft]' }]);
    expect(onMove).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
    document.body.removeEventListener('keydown', onKeyDown);
  });

  it('UIC-DRAG-INTERACTIONS-1.2 UIC-DRAG-INTERACTIONS-1.3 resets a captured gesture when its mode changes without disabling new presses', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const onCancel = vi.fn();
    const gesture = (resetKey: string) => (
      <Gesture resetKey={resetKey} onMove={onMove} onEnd={onEnd} onCancel={onCancel} />
    );
    const { rerender } = render(gesture('editing'));
    const button = screen.getByRole('button', { name: 'Move' });
    const { release } = observeCapture(button);
    await user.pointer({ keys: '[TouchA>]', target: button, coords: { x: 10, y: 10 } });
    await user.pointer({ keys: '[TouchB>]', target: button });
    rerender(gesture('viewing'));
    expect(release).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledExactlyOnceWith({ x: 10 });
    await user.pointer({ pointerName: 'TouchB', target: button, coords: { x: 30, y: 10 } });
    await user.pointer({ keys: '[/TouchB]' });
    rerender(gesture('editing'));
    await user.pointer({ pointerName: 'TouchA', target: button, coords: { x: 40, y: 10 } });
    await user.pointer({ keys: '[/TouchA]' });
    expect(onMove).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
    rerender(gesture('viewing'));
    await user.pointer([
      { keys: '[MouseLeft>]', target: button, coords: { x: 10, y: 10 } },
      { target: button, coords: { x: 30, y: 10 } },
      { keys: '[/MouseLeft]' },
    ]);
    expect(onMove).toHaveBeenCalledExactlyOnceWith(20);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('UIC-DRAG-INTERACTIONS-1.1 UIC-DRAG-INTERACTIONS-1.3 drops a disabled gesture and never resumes it after re-enabling', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(<Gesture onMove={onMove} onEnd={onEnd} />);
    const button = screen.getByRole('button', { name: 'Move' });
    const { capture, release } = observeCapture(button);
    await user.pointer({ keys: '[MouseLeft>]', target: button, coords: { x: 10, y: 10 } });
    rerender(<Gesture onMove={onMove} onEnd={onEnd} onCancel={onCancel} isDisabled />);
    expect(release).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledExactlyOnceWith({ x: 10 });
    rerender(<Gesture onMove={onMove} onEnd={onEnd} onCancel={vi.fn()} isDisabled />);
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.pointer({ target: button, coords: { x: 25, y: 10 } });
    rerender(<Gesture onMove={onMove} onEnd={onEnd} />);
    await user.pointer({ target: button, coords: { x: 40, y: 10 } });
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onMove).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();

    rerender(<Gesture onMove={onMove} onEnd={onEnd} isDisabled />);
    await user.pointer({ keys: '[MouseLeft]', target: button });
    expect(capture).toHaveBeenCalledTimes(1);
    rerender(<Gesture onMove={onMove} onEnd={onEnd} />);
    await user.pointer([
      { keys: '[MouseLeft>]', target: button, coords: { x: 10, y: 10 } },
      { target: button, coords: { x: 30, y: 10 } },
      { keys: '[/MouseLeft]' },
    ]);
    expect(onMove).toHaveBeenCalledExactlyOnceWith(20);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('UIC-DRAG-INTERACTIONS-1.1 UIC-DRAG-INTERACTIONS-1.2 follows one primary pointer and ignores a second pointer', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    render(<Gesture onStart={onStart} onMove={onMove} onEnd={onEnd} />);
    const button = screen.getByRole('button', { name: 'Move' });
    const { capture, release } = observeCapture(button);
    await user.pointer({ keys: '[TouchA>]', target: button, coords: { x: 10, y: 10 } });
    await user.pointer([
      { keys: '[TouchB>]', target: button },
      { pointerName: 'TouchB', target: button, coords: { x: 100, y: 10 } },
      { keys: '[/TouchB]' },
    ]);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onMove).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
    await user.pointer({ pointerName: 'TouchA', target: button, coords: { x: 30, y: 10 } });
    expect(onMove).toHaveBeenLastCalledWith(20);
    await user.pointer({ keys: '[/TouchA]' });
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledExactlyOnceWith(requireDefined(onStart.mock.calls[0])[0]);
  });

  it('UIC-DRAG-INTERACTIONS-1.3 cancels once for cancellation or lost capture and ignores later endings', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    const onEnd = vi.fn();
    render(<Gesture onStart={onStart} onMove={vi.fn()} onEnd={onEnd} />);
    const button = screen.getByRole('button', { name: 'Move' });
    const { release } = observeCapture(button);
    await user.pointer({ keys: '[MouseLeft>]', target: button });
    const pointerId = requireDefined(onStart.mock.calls[0])[0];
    fireEvent.pointerCancel(button, { pointerId });
    fireEvent.lostPointerCapture(button, { pointerId });
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
    expect(release).toHaveBeenCalledTimes(1);
    await user.pointer({ keys: '[MouseLeft>]', target: button });
    fireEvent.lostPointerCapture(button, { pointerId });
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(onEnd.mock.calls).toEqual([[true], [true]]);
  });

  it('UIC-DRAG-INTERACTIONS-1.3 goes on when a child loses the capture of a touch to the element', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    const onEnd = vi.fn();
    render(<Gesture capture={false} onStart={onStart} onMove={vi.fn()} onEnd={onEnd} />);
    const button = screen.getByRole('button', { name: 'Move' });
    observeCapture(button);
    await user.pointer({ keys: '[TouchA>]', target: screen.getByText('Move') });
    const pointerId = requireDefined(onStart.mock.calls[0])[0];
    fireEvent.lostPointerCapture(screen.getByText('Move'), { pointerId });
    expect(onEnd).not.toHaveBeenCalled();
    fireEvent.lostPointerCapture(button, { pointerId });
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('UIC-DRAG-INTERACTIONS-1.6 starts no text selection while a gesture is active', async () => {
    const user = userEvent.setup();
    render(<Gesture onMove={vi.fn()} onEnd={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Move' });
    observeCapture(button);
    expect(
      fireEvent(document.body, new Event('selectstart', { bubbles: true, cancelable: true })),
    ).toBe(true);
    await user.pointer({ keys: '[MouseLeft>]', target: button });
    expect(
      fireEvent(document.body, new Event('selectstart', { bubbles: true, cancelable: true })),
    ).toBe(false);
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(
      fireEvent(document.body, new Event('selectstart', { bubbles: true, cancelable: true })),
    ).toBe(true);
  });

  it('UIC-DRAG-INTERACTIONS-1.3 UIC-DRAG-INTERACTIONS-1.4 releases a deferred capture on unmount without reporting a drop', async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    const { unmount } = render(<Gesture capture={false} onMove={vi.fn()} onEnd={onEnd} />);
    const button = screen.getByRole('button', { name: 'Move' });
    const { capture, release } = observeCapture(button);
    await user.pointer({ keys: '[MouseLeft>]', target: button });
    expect(capture).not.toHaveBeenCalled();
    await user.pointer({ target: button, coords: { x: 20, y: 10 } });
    expect(capture).toHaveBeenCalledTimes(1);
    unmount();
    expect(release).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('UIC-DRAG-INTERACTIONS-1.3 abandons an uncaptured gesture released outside its element', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const onCancel = vi.fn();
    render(<Gesture capture={false} onMove={onMove} onEnd={onEnd} onCancel={onCancel} />);
    const button = screen.getByRole('button', { name: 'Move' });
    await user.pointer({ keys: '[MouseLeft>]', target: button, coords: { x: 10, y: 10 } });
    await user.pointer({ keys: '[/MouseLeft]', target: document.body });
    expect(onCancel).toHaveBeenCalledExactlyOnceWith({ x: 10 });
    await user.pointer({ target: button, coords: { x: 60, y: 10 } });
    await user.pointer({ keys: '[MouseLeft>]', target: button, coords: { x: 20, y: 10 } });
    await user.pointer({ target: button, coords: { x: 35, y: 10 } });
    await user.pointer({ keys: '[/MouseLeft]', target: button });
    expect(onMove.mock.calls).toEqual([[15]]);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each(['mouse', 'pen'])(
    'UIC-DRAG-INTERACTIONS-1.3 ends a %s gesture whose release went unseen at the next move or press',
    (pointerType) => {
      const onMove = vi.fn();
      const onEnd = vi.fn();
      render(<Gesture capture={false} onMove={onMove} onEnd={onEnd} />);
      const button = screen.getByRole('button', { name: 'Move' });
      const pointer = { pointerId: 1, pointerType, isPrimary: true, button: 0 };
      // The release happened where the document did not hear it (another frame, for example), so no
      // user-event call can stand in for it.
      /* eslint-disable testing-library/prefer-user-event -- a release the document did not hear, which no user-event call makes */
      fireEvent.pointerDown(button, { ...pointer, buttons: 1, clientX: 10 });
      fireEvent.pointerMove(button, { ...pointer, buttons: 0, clientX: 40 });
      expect(onMove).not.toHaveBeenCalled();
      expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
      fireEvent.pointerDown(button, { ...pointer, buttons: 1, clientX: 10 });
      fireEvent.pointerDown(button, { ...pointer, buttons: 1, clientX: 20 });
      expect(onEnd.mock.calls).toEqual([[true], [true]]);
      fireEvent.pointerMove(button, { ...pointer, buttons: 1, clientX: 50 });
      /* eslint-enable testing-library/prefer-user-event */
      expect(onMove).toHaveBeenCalledExactlyOnceWith(30);
    },
  );

  it('UIC-DRAG-INTERACTIONS-1.1 UIC-DRAG-INTERACTIONS-1.5 refuses a press and uses current callbacks throughout a later gesture', async () => {
    const user = userEvent.setup();
    const previous = vi.fn();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const { rerender } = render(<Gesture accepts={false} onMove={previous} onEnd={previous} />);
    const button = screen.getByRole('button', { name: 'Move' });
    await user.pointer({ keys: '[MouseLeft]', target: button });
    expect(previous).not.toHaveBeenCalled();
    rerender(<Gesture onMove={previous} onEnd={previous} />);
    await user.pointer({ keys: '[MouseLeft>]', target: button, coords: { x: 10, y: 10 } });
    rerender(<Gesture onMove={onMove} onEnd={onEnd} />);
    await user.pointer({ target: button, coords: { x: 25, y: 10 } });
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(previous).not.toHaveBeenCalled();
    expect(onMove).toHaveBeenCalledExactlyOnceWith(15);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('UIC-DRAG-INTERACTIONS-1.1 leaves a press in an overlay its content opened alone', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    function Surface() {
      const handlers = usePointerDrag<HTMLDivElement, true>({
        onStart: () => {
          onStart();
          return true;
        },
        onMove: () => undefined,
      });
      return (
        <div aria-label="Surface" role="group" {...handlers}>
          <p>Inside</p>
          {createPortal(<p>Overlay</p>, document.body)}
        </div>
      );
    }
    render(<Surface />);
    await user.pointer({ keys: '[MouseLeft]', target: screen.getByText('Overlay') });
    expect(onStart).not.toHaveBeenCalled();
    await user.pointer({ keys: '[MouseLeft]', target: screen.getByText('Inside') });
    expect(onStart).toHaveBeenCalledOnce();
  });
});
