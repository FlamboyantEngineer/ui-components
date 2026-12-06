'use client';

import { type RefCallback, type RefObject, useContext, useMemo } from 'react';
import type { Orientation } from '../../core/props.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { useToolbarScroll } from '../toolbar-row/toolbar-row.js';
import { useTabActionScroll } from './tab-action-room.js';
import { type TabListModel, TabsSharedContext } from './tab-actions.js';
import { useTabOverflow } from './tab-bar.js';
import { useCenterSelectedTab, useListOverflow } from './tab-list-overflow.js';
import type { TabListPartsModel } from './tab-list-parts.js';

interface ListLayoutOptions {
  state: TabListModel | null;
  parts: TabListPartsModel | null;
  orientation: Orientation;
  isMenu: boolean;
  isStrip: boolean;
  setListRef: RefCallback<HTMLDivElement>;
}

/** Share the native list ref across menu measurement, scrolling and the caller. */
export function useTabListLayout(
  listRef: RefObject<HTMLDivElement | null>,
  { state, parts, orientation, isMenu, isStrip, setListRef }: ListLayoutOptions,
) {
  const { editingKey } = useContext(TabsSharedContext);
  const selectedKey = state?.selectedKey ?? null;
  const scrollActions = useTabActionScroll(listRef, { model: parts, selectedKey, enabled: isMenu });
  const menuMode = isMenu && !scrollActions;
  const menu = useTabOverflow(state, menuMode, { editingKey, parts });
  // A menu list that falls back to scrolling is a scroll strip too, so it takes the wheel.
  const scroll = useToolbarScroll(isStrip || (isMenu && scrollActions));
  const scrollOverflowing = useListOverflow(listRef, orientation);
  useCenterSelectedTab(listRef, { orientation, selectedKey });
  const elementRef = useMemo(
    () => mergeRefs(setListRef, menu.itemContainerRef, scroll.stripRef),
    [setListRef, menu.itemContainerRef, scroll.stripRef],
  );
  return {
    menuMode,
    menu,
    scroll,
    elementRef,
    overflowing: menuMode ? menu.hiddenItems.length > 0 : scrollOverflowing,
  };
}

/**
 * Menus, the wheel and scroll buttons serve horizontal lists; a vertical list scrolls. A horizontal
 * `scroll` list is a scroll strip that takes the wheel, buttons or not.
 */
export function resolveTabListParts({
  orientation,
  overflow,
  scrollButtons,
  showEdgeFades,
}: {
  orientation: Orientation;
  overflow: 'scroll' | 'menu';
  scrollButtons: boolean;
  showEdgeFades: boolean;
}) {
  const horizontal = orientation === 'horizontal';
  const isStrip = horizontal && overflow === 'scroll';
  return {
    isMenu: horizontal && overflow === 'menu',
    isStrip,
    hasButtons: isStrip && scrollButtons,
    hasFades: isStrip && showEdgeFades,
    hasEdges: isStrip && (scrollButtons || showEdgeFades),
  };
}
