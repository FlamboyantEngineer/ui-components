'use client';

import type { ReactNode } from 'react';
import { ListLayout, Virtualizer } from '../../primitives/index.js';
import { readSizeProp } from '../../utils/number-props.js';

/** The virtualizer of a virtualized list, whose rows are `rowHeight` high or measured from it. */
export function ListVirtualizer({
  rowHeight,
  measuresRows,
  children,
}: {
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
  return (
    <Virtualizer layout={ListLayout} layoutOptions={layoutOptions}>
      {children}
    </Virtualizer>
  );
}
