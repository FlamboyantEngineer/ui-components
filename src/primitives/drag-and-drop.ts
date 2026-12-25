'use client';

// Drag and drop hooks, drop targets and dropped items, and pointer or keyboard moves.

import { useEffect, useMemo } from 'react';
import { useDrag as useAriaDrag } from 'react-aria';
import { isVirtualDragging } from 'react-aria/private/dnd/DragManager';
import {
  type DragAndDropHooks,
  type DragAndDropOptions,
  useDragAndDrop as useAriaDragAndDrop,
} from 'react-aria-components';
import { nodeOf } from '../utils/is-element.js';
import { getOwnerDocument } from '../utils/owner-window.js';
import { useLatest } from '../utils/use-latest.js';

export { ListKeyboardDelegate, useDrop } from 'react-aria';
export type { DragAndDropHooks, DragAndDropOptions } from 'react-aria-components';
export { DropIndicator, DropZone } from 'react-aria-components';

// A keyboard or screen reader drag makes the rest of the page inert and swallows its presses and
// keys until it is dropped or cancelled. React Aria 3.53 does neither when the dragged element
// leaves the page, so the whole page stayed dead until Escape (UIC-DRAG-INTERACTIONS-3.1). It
// exports no way to end the drag but that key, which its listener on the document takes before
// anything inside the page. Drop this when a pinned React Aria ends the drag itself.
function pressEscape() {
  if (isVirtualDragging())
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
}

function cancelVirtualDrag() {
  pressEscape();
  // A drag listens from the frame after it starts; one that was removed sooner is still open.
  if (isVirtualDragging()) requestAnimationFrame(pressEscape);
}

/** Cancels the keyboard drag of what this component draws when the component leaves the page. */
function useCancelOnRemoval(isDragged: () => boolean) {
  const latest = useLatest(isDragged);
  useEffect(
    () => () => {
      // Once React is done, so the collection's own state is settled when the drag ends.
      if (isVirtualDragging() && latest.current()) queueMicrotask(cancelVirtualDrag);
    },
    [latest],
  );
}

/** Hands a key of another window to the keyboard drag, which takes it as it takes the page's own. */
function passKeyToDrag(event: KeyboardEvent) {
  if (isVirtualDragging()) {
    const { key, code, altKey, ctrlKey, metaKey, shiftKey, repeat } = event;
    const init = { key, code, altKey, ctrlKey, metaKey, shiftKey, repeat, cancelable: true };
    if (!document.dispatchEvent(new KeyboardEvent(event.type, init))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  if (isVirtualDragging()) return;
  const owner = getOwnerDocument(nodeOf(event.target));
  owner.removeEventListener('keydown', passKeyToDrag, true);
  owner.removeEventListener('keyup', passKeyToDrag, true);
}

// React Aria 3.53 hears the keys of a keyboard drag on the script's document only, while it makes
// that whole page inert: a drag started in a frame or a popup window could be neither moved, dropped
// nor cancelled, and the page stayed dead (UIC-DRAG-INTERACTIONS-3.2). Drop this when a pinned
// React Aria listens in the dragged element's own document.
function followDragKeys(target: EventTarget | null) {
  const owner = getOwnerDocument(nodeOf(target));
  if (owner === document || !isVirtualDragging()) return;
  owner.addEventListener('keydown', passKeyToDrag, true);
  owner.addEventListener('keyup', passKeyToDrag, true);
}

/** Runs a handler that may start a keyboard drag, then hears the drag's keys where it started. */
function withDragKeys<E extends { target: EventTarget }>(
  handler: ((event: E) => void) | undefined,
): ((event: E) => void) | undefined {
  if (!handler) return undefined;
  return (event) => {
    handler(event);
    followDragKeys(event.target);
  };
}

/** A drag source's props, each of whose handlers that start a keyboard drag hears its keys. */
function hearDragKeys<
  D extends Pick<ReturnType<typeof useAriaDrag>, 'dragProps' | 'dragButtonProps'>,
>(drag: D): D {
  const { dragProps, dragButtonProps } = drag;
  return {
    ...drag,
    dragProps: {
      ...dragProps,
      onKeyUpCapture: withDragKeys(dragProps.onKeyUpCapture),
      onClick: withDragKeys(dragProps.onClick),
      onDragStart: withDragKeys(dragProps.onDragStart),
    },
    dragButtonProps: { ...dragButtonProps, onPress: withDragKeys(dragButtonProps.onPress) },
  };
}

/**
 * React Aria's `useDrag`, whose keyboard drag ends when the dragged element is removed and hears
 * the keys of the window it started in.
 */
export function useDrag(
  options: Parameters<typeof useAriaDrag>[0],
): ReturnType<typeof useAriaDrag> {
  const drag = useAriaDrag(options);
  useCancelOnRemoval(() => drag.isDragging);
  return hearDragKeys(drag);
}

/** React Aria's `useDragAndDrop`, whose keyboard drag ends and is heard as `useDrag`'s is. */
export function useDragAndDrop<T = object>(
  options: DragAndDropOptions<T>,
): { dragAndDropHooks: DragAndDropHooks<T> } {
  const { dragAndDropHooks } = useAriaDragAndDrop<T>(options);
  return useMemo(() => {
    const { useDraggableItem } = dragAndDropHooks;
    if (!useDraggableItem) return { dragAndDropHooks };
    return {
      dragAndDropHooks: {
        ...dragAndDropHooks,
        useDraggableItem: function useRemovableDraggableItem(props, state) {
          // Before the building block's own cleanup, which forgets the dragged key.
          useCancelOnRemoval(() => state.draggedKey === props.key);
          return hearDragKeys(useDraggableItem(props, state));
        },
      },
    };
  }, [dragAndDropHooks]);
}
