'use client';

import { type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { containsComposed } from './composed-focus.js';
import { nodeOf } from './is-element.js';
import {
  capturePointer,
  listenPointerRelease,
  releasePointer,
  swallowNextClick,
} from './pointer-drag.js';
import { useLatest } from './use-latest.js';

interface PointerDragOptions<E extends Element, T> {
  /** Refuse new gestures and release an active gesture without reporting a drop. */
  isDisabled?: boolean | undefined;
  /** A mode change abandons the current gesture without disabling future presses. */
  resetKey?: unknown;
  /**
   * Clears a gesture's preview when a mode change abandons it. Unmounting calls it only with
   * `cancelsOnUnmount`, for a preview that lives above the element owning the gesture.
   */
  onCancel?: ((state: T) => void) | undefined;
  /** Also call `onCancel` when the element unmounts mid-gesture. Defaults to false. */
  cancelsOnUnmount?: boolean | undefined;
  /**
   * Whether the gesture is a drag by now rather than a press: Escape then abandons it, wherever
   * focus is, and reaches nothing else, such as a dialog around the element.
   */
  cancelsOnEscape?: ((state: T) => boolean) | undefined;
  /** Return the gesture's starting data, or null to refuse the press. */
  onStart: (event: PointerEvent<E>) => T | null;
  onMove: (event: PointerEvent<E>, state: T) => void;
  /** Cancellation includes a lost capture; a completed release is reported only once. */
  onEnd?: ((event: PointerEvent<E>, state: T, isCancelled: boolean) => void) | undefined;
  /** False leaves capture to the caller, for a swipe that waits for a threshold. */
  capture?: boolean | undefined;
}

interface PointerDrag<E extends Element, T> {
  pointerId: number;
  element: E;
  state: T;
  resetKey: unknown;
  /** Stops watching the document for Escape and for a release the element did not see. */
  unwatch: () => void;
}

/**
 * Refuses a text selection: a drag selects no text on its way, whatever the stylesheet, so the
 * browser never starts a selection that would auto-scroll the page once the pointer leaves it.
 */
function keepSelection(event: Event) {
  event.preventDefault();
}

/**
 * Calls `onRelease` when the document sees `pointerId` released or cancelled. Without capture, a
 * release outside the element reaches only the document; one over the element bubbles there after
 * the element's own handler has ended the drag, so it finds nothing to end. `onEscape` hears the
 * Escape key before anything in the page and tells whether it took it.
 */
function watchDocument(
  element: Element,
  pointerId: number,
  { onRelease, onEscape }: { onRelease: () => void; onEscape: () => boolean },
): () => void {
  const owner = element.ownerDocument;
  const listener = (event: Event) => {
    if ('pointerId' in event && event.pointerId === pointerId) onRelease();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !onEscape()) return;
    event.preventDefault();
    event.stopPropagation();
  };
  owner.addEventListener('pointerup', listener);
  owner.addEventListener('pointercancel', listener);
  owner.addEventListener('selectstart', keepSelection);
  owner.addEventListener('keydown', onKeyDown, true);
  return () => {
    owner.removeEventListener('pointerup', listener);
    owner.removeEventListener('pointercancel', listener);
    owner.removeEventListener('selectstart', keepSelection);
    owner.removeEventListener('keydown', onKeyDown, true);
  };
}

/** A press of the primary pointer's main button in the element's own DOM. */
function startsDrag(event: PointerEvent): boolean {
  if (event.button !== 0 || event.isPrimary === false) return false;
  return containsComposed(event.currentTarget, nodeOf(event.target));
}

/**
 * Whether a mouse or pen moves with no button pressed. Both keep their pointer id, so during a
 * gesture such a move follows a release the element did not see.
 */
function hovers(event: PointerEvent): boolean {
  return event.buttons === 0 && (event.pointerType === 'mouse' || event.pointerType === 'pen');
}

/**
 * One primary-pointer gesture at a time. Moves and endings from other pointers are ignored;
 * release, cancellation, Escape, lost capture and unmount share the same capture cleanup. A gesture whose
 * release the element never saw (no capture, released outside) ends as abandoned when the document
 * sees the release, when a mouse or pen moves with no button pressed, or when a new primary press starts.
 * React bubbles a press in a dialog or popover to the element that rendered it, so a press outside
 * the element's own DOM starts nothing.
 */
export function usePointerDrag<E extends Element, T>(options: PointerDragOptions<E, T>) {
  const active = useRef<PointerDrag<E, T> | null>(null);
  const onCancel = useLatest(options.onCancel);
  const cancelsOnUnmount = useLatest(options.cancelsOnUnmount ?? false);
  const cancelsOnEscape = useLatest(options.cancelsOnEscape);
  const isDisabled = options.isDisabled ?? false;
  const cancel = useCallback(() => {
    const drag = active.current;
    active.current = null;
    if (drag) {
      drag.unwatch();
      releasePointer(drag.element, drag.pointerId);
    }
    return drag;
  }, []);
  useEffect(
    () => () => {
      const drag = cancel();
      if (drag && cancelsOnUnmount.current) onCancel.current?.(drag.state);
    },
    [cancel, cancelsOnUnmount, onCancel],
  );
  useLayoutEffect(() => {
    const drag = active.current;
    if (!drag || (!isDisabled && Object.is(drag.resetKey, options.resetKey))) return;
    cancel();
    onCancel.current?.(drag.state);
  }, [cancel, isDisabled, options.resetKey, onCancel]);

  const finish = (event: PointerEvent<E>, isCancelled: boolean) => {
    const drag = active.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    cancel();
    options.onEnd?.(
      event,
      drag.state,
      isCancelled || isDisabled || !Object.is(drag.resetKey, options.resetKey),
    );
  };
  return {
    onPointerDown: (event: PointerEvent<E>) => {
      if (isDisabled || !startsDrag(event)) return;
      // A primary press while a gesture is active means its release went unseen: it is stale.
      const stale = cancel();
      if (stale) options.onEnd?.(event, stale.state, true);
      const state = options.onStart(event);
      if (state === null) return;
      const { pointerId, currentTarget: element } = event;
      const abandon = () => {
        const drag = cancel();
        if (drag) onCancel.current?.(drag.state);
      };
      const unwatch = watchDocument(element, pointerId, {
        onRelease: abandon,
        onEscape: () => {
          if (!cancelsOnEscape.current?.(state)) return false;
          abandon();
          // The button is still down: its release clicks nothing the abandoned drag started over.
          const onRelease = () => swallowNextClick(element);
          listenPointerRelease({ element, pointerId, onRelease, onCancel: () => {} });
          return true;
        },
      });
      active.current = { pointerId, element, state, resetKey: options.resetKey, unwatch };
      if (options.capture !== false) capturePointer(event);
    },
    onPointerMove: (event: PointerEvent<E>) => {
      const drag = active.current;
      if (drag?.pointerId !== event.pointerId) return;
      if (hovers(event)) finish(event, true);
      else if (!isDisabled && Object.is(drag.resetKey, options.resetKey))
        options.onMove(event, drag.state);
    },
    onPointerUp: (event: PointerEvent<E>) => finish(event, false),
    onPointerCancel: (event: PointerEvent<E>) => finish(event, true),
    // Taking over the capture a touch has from its press is a loss for the child, which bubbles here.
    onLostPointerCapture: (event: PointerEvent<E>) => {
      if (event.target === event.currentTarget) finish(event, true);
    },
  };
}
