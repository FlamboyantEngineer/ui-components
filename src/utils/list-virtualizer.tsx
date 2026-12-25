'use client';

import { type ReactNode, useState } from 'react';
import { ListLayout, Virtualizer } from '../primitives/index.js';
import { keepDrawnWhileHidden } from './hidden-layout.js';
import { keepItemsFindable } from './measured-layout.js';

interface ListVirtualizerProps {
  layoutOptions: ConstructorParameters<typeof ListLayout>[0];
  /** Follows the size of each row drawn, for rows that change size by themselves. */
  shouldObserveItemSize?: boolean | undefined;
  children: ReactNode;
}

/** Draws only the rows in view of the list inside it, and its focused row wherever it is. */
export function ListVirtualizer({
  layoutOptions,
  shouldObserveItemSize,
  children,
}: ListVirtualizerProps) {
  const [layout] = useState(() => keepDrawnWhileHidden(keepItemsFindable(new ListLayout())));
  return (
    <Virtualizer
      layout={layout}
      layoutOptions={layoutOptions}
      shouldObserveItemSize={shouldObserveItemSize}
    >
      {children}
    </Virtualizer>
  );
}
