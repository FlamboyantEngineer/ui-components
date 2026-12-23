// A panel holding a long collection, shared by the labs of the collections that virtualize by
// themselves: its rows arrive, it gets narrower and it hides, and the reader's row stays in view.

import { type ReactNode, useState } from 'react';
import { Button } from '../../src/components/button/button.js';

/** One row of a long collection; every other one is a single line, the rest are two to four. */
export interface LongRow {
  id: string;
  name: string;
  note: string;
}

const words = 'a note long enough to wrap onto more lines in a panel this wide';

export const longRows: LongRow[] = Array.from({ length: 400 }, (_, index) => ({
  id: `item-${index + 1}`,
  name: `Item ${index + 1}`,
  note:
    index % 2 === 0 ? 'One line' : Array.from({ length: (index % 3) + 1 }, () => words).join(' '),
}));

/**
 * The first 100 of 400 rows, which the button brings in, in a panel the reader can make narrower
 * and hide.
 */
export function LongCollectionPanel({
  name,
  initialCount = 100,
  children,
}: {
  name: string;
  initialCount?: number;
  children: (rows: LongRow[]) => ReactNode;
}) {
  const [count, setCount] = useState(initialCount);
  const [isNarrow, setNarrow] = useState(false);
  const [isHidden, setHidden] = useState(false);
  return (
    <div data-lab-demo={name} style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button size="sm" onPress={() => setCount(count === 100 ? 400 : 100)}>
          {count === 100 ? 'Bring 300 more' : 'Keep 100'}
        </Button>
        <Button size="sm" onPress={() => setNarrow(!isNarrow)}>
          {isNarrow ? 'Make wider' : 'Make narrower'}
        </Button>
        <Button size="sm" onPress={() => setHidden(!isHidden)}>
          {isHidden ? 'Show' : 'Hide'}
        </Button>
      </div>
      <div
        data-lab-panel
        hidden={isHidden}
        style={{ width: isNarrow ? 376 : 400, height: 320, overflow: 'hidden' }}
      >
        {children(longRows.slice(0, count))}
      </div>
    </div>
  );
}
