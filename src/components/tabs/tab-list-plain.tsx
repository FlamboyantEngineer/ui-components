'use client';

import { plainTabActions } from './tab-actions.js';
import { type PlainTabsListProps, TabListBase } from './tab-list-base.js';

/**
 * A `TabsList` whose tabs are only selected, for the library's own fixed tabs: without the menus,
 * renaming, reordering and removal of `TabsList`, it brings none of their code in.
 */
export function PlainTabsList(props: PlainTabsListProps) {
  return <TabListBase {...props} actions={plainTabActions} />;
}
