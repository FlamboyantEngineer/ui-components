'use client';

import { type ReactElement, useContext, useRef } from 'react';
import { ListLayout, Virtualizer } from '../../primitives/index.js';
import { useFocusKeptInView } from '../../utils/use-focus-kept-in-view.js';
import { useHighlightKeptInView } from '../../utils/use-highlight-kept-in-view.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useOpenListVirtualization } from '../../utils/use-open-list-virtualization.js';
import type { MenuEntry, MenuProps } from './menu.js';
import { type MenuSize, MenuSizeContext } from './menu-context.js';

/** A row's height before it is measured, in pixels; rows and headings then measure themselves. */
const estimatedRowHeights: Record<MenuSize, number> = { sm: 24, md: 28, lg: 32 };

/** How many items the entries hold, inside sections too; a submenu's entries are its own list. */
function countItems(entries: readonly MenuEntry[]): number {
  return entries.reduce((count, entry) => {
    if (entry.type === 'separator') return count;
    return count + (entry.type === 'section' ? countItems(entry.items) : 1);
  }, 0);
}

/**
 * Whether a menu draws only the rows in view: as the caller says, else when its `items` are more
 * than 100 as it opens. Until then a menu given as children draws them all. The returned ref keeps
 * the focused or highlighted row of such a menu in view while the rows around it are measured.
 */
export function useMenuVirtualization({
  virtualized,
  children,
  items,
  onLoadMore,
}: Pick<MenuProps, 'virtualized' | 'children' | 'items' | 'onLoadMore'>) {
  const isData = children === undefined || children === null;
  const isLong = useOpenListVirtualization(isData && items ? countItems(items) : 0, {
    view: 'open',
    isPaged: onLoadMore !== undefined,
  });
  const isVirtualized = virtualized ?? isLong;
  const menuRef = useRef<HTMLDivElement>(null);
  useFocusKeptInView(menuRef, isVirtualized);
  return { isVirtualized, ref: useMergedRefs(menuRef, useHighlightKeptInView(isVirtualized)) };
}

/**
 * Renders only the rows in view (React Aria `Virtualizer` with a list layout). Rows, section
 * headings and separators measure themselves, so entries with descriptions and every stylesheet's
 * row height fit.
 */
export function MenuVirtualizer({ children }: { children: ReactElement }) {
  const height = estimatedRowHeights[useContext(MenuSizeContext)];
  return (
    <Virtualizer
      layout={ListLayout}
      layoutOptions={{
        estimatedRowHeight: height,
        estimatedHeadingHeight: height,
        loaderHeight: height,
      }}
    >
      {children}
    </Virtualizer>
  );
}
