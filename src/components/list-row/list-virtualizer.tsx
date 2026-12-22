'use client';

import { type ReactNode, type Ref, useImperativeHandle, useState } from 'react';
import { ListLayout, Virtualizer } from '../../primitives/index.js';
import { keepMeasuredSizes } from '../../utils/measured-layout.js';
import { readSizeProp } from '../../utils/number-props.js';
import type { RevealLayout } from '../../utils/use-collection-handle.js';

/** The virtualizer of a virtualized list, whose rows are `rowHeight` high or measured from it. */
export function ListVirtualizer({
  layoutRef,
  rowHeight,
  measuresRows,
  children,
}: {
  /** Receives the list's layout, which places the rows it has not drawn. */
  layoutRef: Ref<RevealLayout>;
  rowHeight: number | undefined;
  measuresRows: boolean;
  children: ReactNode;
}) {
  // 48 pixels by default, as `rowHeight` documents.
  const height = readSizeProp(rowHeight, 48, 'ListView rowHeight');
  // A list that virtualizes by itself measures its rows, so they keep their stylesheet heights.
  const layoutOptions = measuresRows
    ? { estimatedRowHeight: height, estimatedHeadingHeight: height, loaderHeight: height }
    : { rowHeight: height, headingHeight: height, loaderHeight: height };
  const [layout] = useState(() => keepMeasuredSizes(new ListLayout()));
  useImperativeHandle(layoutRef, () => layout, [layout]);
  return (
    <Virtualizer layout={layout} layoutOptions={layoutOptions}>
      {children}
    </Virtualizer>
  );
}
