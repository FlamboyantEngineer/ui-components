'use client';

import { useId, useState } from 'react';

/** `hasRows` is false while the host builds the readings, so marks reference no missing row. */
export function useReadingSelection(hasRows: boolean) {
  const prefix = useId();
  const [current, setCurrent] = useState<string>();
  const rowId = (key: string) => prefix + '-' + encodeURIComponent(JSON.stringify(key));
  return {
    current,
    rowId,
    /** The row a plot mark references with `aria-details`, if the chart draws it. */
    details: (key: string) => (hasRows ? rowId(key) : undefined),
    select: (key: string, owner?: Document) => {
      setCurrent(key);
      owner?.getElementById(rowId(key))?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    },
  };
}
