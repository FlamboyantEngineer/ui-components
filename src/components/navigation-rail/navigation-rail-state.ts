'use client';

// The state a navigation rail shares with its sections, items and groups.

import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { createHooks } from '../../core/hooks.js';
import { useLatest } from '../../utils/use-latest.js';

interface NavigationRailState {
  /** The rail shows icons only. */
  isCollapsed: boolean;
  /** Expands a collapsed rail, as pressing a group in it does. */
  expand: () => void;
}

/**
 * Counts the current items inside a group, so the group can say it holds the current page; `isNew`
 * says that the item just became the current one.
 */
type CurrentItemRegistry = (isNew: boolean) => () => void;

export const navigationRailHooks = createHooks(
  'navigation-rail',
  [
    'header',
    'toggle',
    'body',
    'footer',
    'resize-handle',
    'section',
    'section-title',
    'list',
    'item',
    'link',
    'icon',
    'monogram',
    'label',
    'count',
    'group',
    'group-trigger',
    'indicator',
    'group-panel',
  ],
  {
    root: 'sidebar',
    header: 'sidebar-header',
    toggle: 'sidebar-trigger',
    body: 'sidebar-content',
    footer: 'sidebar-footer',
    'resize-handle': 'sidebar-rail',
    section: 'sidebar-group',
    'section-title': 'sidebar-group-label',
    list: 'sidebar-menu',
    item: 'sidebar-menu-item',
    link: 'sidebar-menu-button',
    count: 'sidebar-menu-badge',
    'group-panel': 'sidebar-menu-sub',
  },
);

export const NavigationRailContext = createContext<NavigationRailState>({
  isCollapsed: false,
  expand: () => {},
});

export const CurrentItemContext = createContext<CurrentItemRegistry | null>(null);

/**
 * Tells the enclosing groups, while `isCurrent` holds, that they hold a current item, and whether it
 * just became one: an item shown again after `Activity` hid it was current all along.
 */
export function useReportCurrent(isCurrent: boolean) {
  const register = useContext(CurrentItemContext);
  const wasReported = useRef(false);
  useLayoutEffect(() => {
    const isNew = isCurrent && !wasReported.current;
    wasReported.current = isCurrent;
    return isCurrent && register ? register(isNew) : undefined;
  }, [isCurrent, register]);
}

/**
 * Whether a group holds a current item, and the registry for the items and groups below it. The
 * registry also tells the group's own group, and calls `onArrive` when a new current item comes into
 * a group that held none.
 */
export function useCurrentItems(onArrive: () => void): [boolean, CurrentItemRegistry] {
  const registerAbove = useContext(CurrentItemContext);
  const [count, setCount] = useState(0);
  const holdsCurrent = count > 0;
  // What the last render held: a move between two items of the group is no arrival.
  const latest = useLatest({ holdsCurrent, onArrive });
  const register = useCallback(
    (isNew: boolean) => {
      setCount((value) => value + 1);
      if (isNew && !latest.current.holdsCurrent) latest.current.onArrive();
      const leaveAbove = registerAbove?.(isNew);
      return () => {
        setCount((value) => value - 1);
        leaveAbove?.();
      };
    },
    [latest, registerAbove],
  );
  return [holdsCurrent, register];
}
