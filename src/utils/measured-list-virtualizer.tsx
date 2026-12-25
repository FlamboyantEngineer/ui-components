'use client';

import { type ReactNode, type Ref, useImperativeHandle, useState } from 'react';
import { ListLayout, Virtualizer } from '../primitives/index.js';
import { keepDrawnWhileHidden } from './hidden-layout.js';
import { keepItemsFindable, keepMeasuredSizes } from './measured-layout.js';
import type { RevealLayout } from './use-collection-handle.js';

interface MeasuredListVirtualizerProps {
  /** Receives the layout, which places the rows not drawn; null while every row is drawn. */
  layoutRef: Ref<RevealLayout | null>;
  /**
   * The height of a row, which heading rows and the loading row take too; `null` draws every row in
   * flow.
   */
  height: number | null;
  /** Takes `height` as an estimate and each row's own height once it is drawn or changes size. */
  isMeasured: boolean;
  children: ReactNode;
}

/** The virtualizer of a list or tree, which stays in place while it turns on or off. */
export function MeasuredListVirtualizer({
  layoutRef,
  height,
  isMeasured,
  children,
}: MeasuredListVirtualizerProps) {
  const [layout] = useState(() =>
    keepDrawnWhileHidden(keepItemsFindable(keepMeasuredSizes(new ListLayout()))),
  );
  const isVirtualized = height !== null;
  useImperativeHandle<RevealLayout | null, RevealLayout | null>(
    layoutRef,
    () => (isVirtualized ? layout : null),
    [layout, isVirtualized],
  );
  if (height === null) return children;
  const layoutOptions = isMeasured
    ? { estimatedRowHeight: height, estimatedHeadingHeight: height, loaderHeight: height }
    : { rowHeight: height, headingHeight: height, loaderHeight: height };
  return (
    <Virtualizer layout={layout} layoutOptions={layoutOptions} shouldObserveItemSize={isMeasured}>
      {children}
    </Virtualizer>
  );
}
