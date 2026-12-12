'use client';

import { useElementSize } from '../../utils/use-element-size.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import type { SplitViewProps } from './split-view.js';

/** Both kinds of split use the parent's content box and keep the same root when the axis changes. */
export function useSplitOrientation({
  ref,
  orientation = 'horizontal',
  getOrientation,
}: Pick<SplitViewProps, 'ref' | 'orientation' | 'getOrientation'>) {
  const [rootRef, setRoot] = useForwardedRef(ref);
  const parent = useElementSize(rootRef, { parent: true, enabled: getOrientation !== undefined });
  return {
    rootRef,
    setRoot,
    orientation: parent && getOrientation ? getOrientation(parent) : orientation,
  };
}
