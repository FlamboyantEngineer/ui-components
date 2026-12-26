import { getOwnerDocument, getOwnerWindow } from './owner-window.js';

/**
 * A callback ref for a slider's track or a color area in a frame or popup window. React Aria 3.53
 * waits for the end of a press on them in the script's window, which hears nothing of a release in
 * another one, so the press never ended: a copy of that release is dispatched there. Drop this
 * when a pinned React Aria listens in the element's window.
 */
export function forwardRelease(element: Element | null): (() => void) | undefined {
  if (!element || getOwnerDocument(element) === document) return undefined;
  const view = getOwnerWindow(element);
  const wait = new AbortController();
  const onPointerDown = (press: PointerEvent) => {
    if (!press.composedPath().includes(element)) return;
    const end = new AbortController();
    const signal = AbortSignal.any([end.signal, wait.signal]);
    const onEnd = (event: PointerEvent) => {
      if (event.pointerId !== press.pointerId) return;
      end.abort();
      window.dispatchEvent(new PointerEvent('pointerup', event));
    };
    view.addEventListener('pointerup', onEnd, { signal });
    view.addEventListener('pointercancel', onEnd, { signal });
  };
  view.addEventListener('pointerdown', onPointerDown, { capture: true, signal: wait.signal });
  return () => wait.abort();
}
