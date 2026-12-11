'use client';

import { type ReactNode, type RefCallback, useId, useMemo } from 'react';
import { mergeClassNames } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Breadcrumb as AriaBreadcrumb } from '../../primitives/index.js';
import { useOverflowItems } from '../../utils/use-overflow-items.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import type { MenuEntry } from '../menu/menu.js';
import { breadcrumbHooks as hooks } from './breadcrumb-hooks.js';

/** What the overflow logic reads of a crumb. */
interface CrumbEntry {
  id?: Key | undefined;
  label: ReactNode;
  textValue?: string | undefined;
  href?: string | undefined;
}

export interface CrumbOverflow {
  /** The key of the overflow crumb, which sits after the first crumb while crumbs are hidden. */
  overflowKey: string;
  /** The keys to render, or `null` to render every crumb with no overflow crumb. */
  visibleKeys: ReadonlySet<Key> | null;
  /** The hidden crumbs' positions in the trail. */
  hiddenIndices: readonly number[];
  /** Every middle crumb is hidden, so the first and current crumbs share what room is left. */
  isCollapsed: boolean;
  containerRef: RefCallback<HTMLElement>;
  indicatorRef: RefCallback<HTMLElement>;
}

interface OverflowCrumbProps {
  id: string;
  menuRef: RefCallback<HTMLElement>;
  items: readonly MenuEntry[];
  onAction: ((key: Key) => void) | undefined;
  isDisabled: boolean | undefined;
  separator: ReactNode;
}

/** A crumb's key: its `id`, or its index. */
export function toCrumbKey(item: CrumbEntry, index: number): Key {
  return item.id ?? index;
}

/** A crumb's text for a menu: `textValue`, a plain-text label, or its key. */
export function toCrumbText(item: CrumbEntry, index: number): string {
  if (item.textValue) return item.textValue;
  return typeof item.label === 'string' ? item.label : String(toCrumbKey(item, index));
}

/**
 * Which crumbs a trail collapsing into a menu keeps: the first and the current crumb always, then as
 * many as fit from the current end. The others leave the trail but stay in its collection.
 */
export function useCrumbOverflow(items: readonly CrumbEntry[], isMenu: boolean): CrumbOverflow {
  const overflowKey = useId();
  const collapses = isMenu && items.length > 2;
  const keys = collapses ? items.map(toCrumbKey) : [];
  const last = keys.length - 1;
  const overflow = useOverflowItems({
    items: keys,
    collapseFrom: 'start',
    getPriority: (_key, index) => (index === 0 || index === last ? 1 : 0),
    // The endpoints never leave: with no room for them, they shrink and ellipsize instead.
    minVisible: 2,
  });
  const visibleKeys = useMemo(() => {
    const visible = new Set<Key>(overflow.visibleItems);
    if (overflow.hiddenItems.length > 0) visible.add(overflowKey);
    return visible;
  }, [overflow.visibleItems, overflow.hiddenItems, overflowKey]);
  const hidden = new Set(overflow.hiddenItems);
  return {
    overflowKey,
    visibleKeys: collapses ? visibleKeys : null,
    hiddenIndices: keys.flatMap((key, index) => (hidden.has(key) ? [index] : [])),
    isCollapsed: collapses && overflow.visibleItems.length === 2,
    containerRef: overflow.containerRef,
    indicatorRef: overflow.indicatorRef,
  };
}

/** The crumb that stands for the hidden ones: a "more" menu of them, then a separator. */
export function OverflowCrumb(props: OverflowCrumbProps) {
  const { id, menuRef, items, onAction, isDisabled, separator } = props;
  const strings = useText(commonStrings);
  return (
    <AriaBreadcrumb
      id={id}
      ref={menuRef}
      className={mergeClassNames(hooks.slotClass('item'), hooks.slotClass('overflow'))}
      data-slot={hooks.dataSlot('item')}
    >
      <DropdownMenu
        iconOnly
        size="xs"
        variant="ghost"
        label={strings.moreItems(items.length)}
        isDisabled={isDisabled}
        items={items}
        onAction={(key) => onAction?.(key)}
      />
      {separator}
    </AriaBreadcrumb>
  );
}
