'use client';

import { useState } from 'react';
import { type DragAndDropOptions, useDragAndDrop } from '../primitives/index.js';

/** No drag source and no drop target: React Aria then makes no drag or drop state. */
const noDragAndDrop: DragAndDropOptions<object> = {};

/**
 * React Aria's drag and drop hooks for a collection that can turn reordering on and off. A
 * collection that has not reordered gets none, so React Aria makes no drag state and its rows
 * neither carry drag hooks nor warn about a missing drag button. Once reordering turns on, the
 * hooks stay, disabled while it is off, since React Aria keeps the hooks a collection mounts with.
 * `hasHooks` turns true with them: the caller keys its collection on it, so the collection mounts
 * afresh once, when reordering first turns on.
 */
export function useCollectionDragAndDrop<T extends object>(
  options: DragAndDropOptions<T>,
  isEnabled: boolean,
) {
  const [hadHooks, setHadHooks] = useState(isEnabled);
  // Adjusting state while rendering, so the render that turns reordering on has the hooks already.
  if (isEnabled && !hadHooks) setHadHooks(true);
  const hasHooks = hadHooks || isEnabled;
  const { dragAndDropHooks } = useDragAndDrop<T>(
    hasHooks ? { ...options, isDisabled: !isEnabled } : noDragAndDrop,
  );
  return { dragAndDropHooks, hasHooks };
}
