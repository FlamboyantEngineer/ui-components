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
import { useLatest } from '../utils/use-latest.js';

export { ListKeyboardDelegate, useDrop, useMove } from 'react-aria';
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

/** React Aria's `useDrag`, whose keyboard drag ends when the dragged element is removed. */
export function useDrag(
  options: Parameters<typeof useAriaDrag>[0],
): ReturnType<typeof useAriaDrag> {
  const drag = useAriaDrag(options);
  useCancelOnRemoval(() => drag.isDragging);
  return drag;
}

/** React Aria's `useDragAndDrop`, whose keyboard drag ends when the dragged item is removed. */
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
          return useDraggableItem(props, state);
        },
      },
    };
  }, [dragAndDropHooks]);
}
