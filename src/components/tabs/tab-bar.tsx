'use client';

// The parts around a list of tabs: scroll buttons, the "more" menu of hidden tabs and the add button.
import type { ComponentType, ReactNode } from 'react';
import { PlusGlyph } from '../../core/glyphs.js';
import type { Key, Orientation } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { useOverflowItems } from '../../utils/use-overflow-items.js';
import { Button } from '../button/button.js';
import { ScrollStrip, type useToolbarScroll } from '../toolbar-row/toolbar-row.js';
import type { TabListModel } from './tab-actions.js';
import { tabsHooks as hooks } from './tab-hooks.js';
import type { TabListPartsModel } from './tab-list-parts.js';
import type { TabOverflowMenuProps } from './tab-overflow-menu.js';

/** Which tabs a menu list keeps, and the elements that measure them. */
type TabOverflow = ReturnType<typeof useTabOverflow>;

interface TabBarProps {
  state: TabListModel;
  orientation: Orientation;
  isMenu: boolean;
  hasButtons: boolean;
  /** Draws a fade over each edge of a scrolling list while that edge hides tabs. */
  hasFades: boolean;
  hasActions: boolean;
  menu: TabOverflow;
  /** The edges past which the list hides tabs, and paging toward one. */
  scroll: Pick<ReturnType<typeof useToolbarScroll>, 'edges' | 'pageToward'>;
  onAdd: (() => void) | undefined;
  /** Draws the menu of the tabs that a menu list hides. */
  OverflowMenu: ComponentType<TabOverflowMenuProps> | undefined;
  children: ReactNode;
}

const noKeys: readonly Key[] = Object.freeze([]);

/**
 * Which tabs a menu list keeps: the tab being renamed, the selected and focused tabs first, then
 * from the start.
 */
export function useTabOverflow(
  state: TabListModel | null,
  isMenu: boolean,
  { editingKey, parts }: { editingKey: Key | null; parts: TabListPartsModel | null },
) {
  const keys =
    isMenu && state ? (parts ? parts.ids : [...state.collection].map((node) => node.key)) : noKeys;
  const selectedKey = state?.selectedKey ?? null;
  const manager = state?.selectionManager;
  const focusedKey = manager?.isFocused ? manager.focusedKey : null;
  const overflow = useOverflowItems({
    items: keys,
    getPriority: (key) => {
      const part = parts?.byId.get(String(key));
      if (part?.kind === 'action') return 4;
      const tabKey = part?.key ?? key;
      return tabKey === editingKey ? 3 : tabKey === selectedKey ? 2 : tabKey === focusedKey ? 1 : 0;
    },
  });
  const tabKeys = (ids: readonly Key[]) =>
    parts
      ? ids.flatMap((id) => {
          const part = parts.byId.get(String(id));
          return part?.kind === 'tab' ? [part.key] : [];
        })
      : ids;
  const visibleKeys = new Set(tabKeys(overflow.visibleItems));
  return {
    ...overflow,
    hiddenItems: tabKeys(overflow.hiddenItems),
    visibleKeys: isMenu ? visibleKeys : null,
    visibleParts: parts && isMenu ? new Set(overflow.visibleItems.map(String)) : null,
  };
}

/** The parts around a list: scroll buttons and edge fades, the "more" menu of hidden tabs and the add button. */
export function TabBar({
  state,
  orientation,
  isMenu,
  hasButtons,
  hasFades,
  hasActions,
  menu,
  scroll,
  onAdd,
  OverflowMenu,
  children,
}: TabBarProps) {
  const { containerRef, indicatorRef, hiddenItems } = menu;
  const strings = useText(commonStrings);
  return (
    <div
      ref={isMenu ? containerRef : undefined}
      {...hooks.slot('bar', {
        overflow: isMenu ? 'menu' : 'scroll',
        orientation,
        inlineActions: hasActions,
      })}
    >
      <ScrollStrip
        hooks={hooks}
        edges={scroll.edges}
        onPage={scroll.pageToward}
        hasButtons={hasButtons}
        fadeHooks={hasFades && !isMenu ? hooks : undefined}
      >
        {children}
      </ScrollStrip>
      {OverflowMenu && isMenu && hiddenItems.length > 0 ? (
        <div ref={indicatorRef} {...hooks.slot('overflow')}>
          <OverflowMenu state={state} keys={hiddenItems} />
        </div>
      ) : null}
      {onAdd ? (
        <Button
          {...hooks.slot('add')}
          icon={PlusGlyph}
          label={strings.addTab}
          size="sm"
          onPress={onAdd}
        />
      ) : null}
    </div>
  );
}
