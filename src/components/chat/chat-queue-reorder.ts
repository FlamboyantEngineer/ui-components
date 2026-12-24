'use client';

import { type RefObject, useRef } from 'react';
import { dropBeside, placeBeside } from '../../utils/list-moves.js';
import { useDragType } from '../../utils/use-drag-type.js';
import { useItemDrag } from '../../utils/use-item-drag.js';
import type { ChatQueuedMessage } from './chat-controller.js';

export interface ChatQueueReorder {
  draggingRef: RefObject<string | null>;
  dragType: string;
  isPending: boolean;
  queue: readonly ChatQueuedMessage[];
  onMove: ((queue: readonly ChatQueuedMessage[]) => void) | undefined;
}

/** The queue alone owns this drag type, so another chat cannot take its messages. */
export function useQueueReorder(
  queue: ChatQueueReorder['queue'],
  onMove: ChatQueueReorder['onMove'],
  isPending: boolean,
): ChatQueueReorder {
  const draggingRef = useRef<string | null>(null);
  return { draggingRef, isPending, dragType: useDragType('chat-queue'), queue, onMove };
}

/** React Aria pointer and keyboard dragging, armed only by this row's handle. */
export function useQueueRowDrag(
  entry: ChatQueuedMessage,
  reorder: ChatQueueReorder,
  isDisabled: boolean,
) {
  const ref = useRef<HTMLLIElement>(null);
  const resolveMove = () => {
    const key = reorder.draggingRef.current;
    const ids = reorder.queue.map((item) => item.id);
    return key === null ? null : dropBeside(ids, { key, targetKey: entry.id });
  };
  const drag = useItemDrag({
    ref,
    key: entry.id,
    textValue: entry.text,
    dragType: reorder.dragType,
    dragging: reorder.draggingRef,
    isDisabled: isDisabled || !reorder.onMove,
    resolveMove,
    onMove: ({ key, targetKey, position }) =>
      reorder.onMove?.(
        placeBeside(reorder.queue, { keys: [key], targetKey, position }, (item) => item.id),
      ),
  });
  return { ref, ...drag };
}
