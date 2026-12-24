// A split of three tabs.

import type { SplitTabsNode } from '../src/components/split-tabs/split-tabs.js';

/** Two tabs beside a third. */
export const twoViews: SplitTabsNode = {
  type: 'split',
  id: 'root',
  orientation: 'horizontal',
  children: [
    { type: 'group', id: 'a', tabs: ['north', 'south'], selectedKey: 'south' },
    { type: 'group', id: 'b', tabs: ['east'] },
  ],
};
