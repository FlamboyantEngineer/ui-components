'use client';

import { useState } from 'react';

/**
 * The options a collection that can turn reordering on and off hands to `useDragAndDrop` from the
 * primitives. A collection that has not reordered gets none, so React Aria makes no drag state and
 * its rows neither carry drag hooks nor warn about a missing drag button. Once reordering turns on,
 * the options stay, disabled while it is off, since React Aria keeps the hooks a collection mounts
 * with. `hasHooks` turns true with them: the caller keys its collection on it, so the collection
 * mounts afresh once, when reordering first turns on.
 */
export function useCollectionDragAndDrop<O extends object>(
  options: O,
  isEnabled: boolean,
): { options: Partial<O> & { isDisabled?: boolean }; hasHooks: boolean } {
  const [hadHooks, setHadHooks] = useState(isEnabled);
  // Adjusting state while rendering, so the render that turns reordering on has the hooks already.
  if (isEnabled && !hadHooks) setHadHooks(true);
  const hasHooks = hadHooks || isEnabled;
  return { options: hasHooks ? { ...options, isDisabled: !isEnabled } : {}, hasHooks };
}
