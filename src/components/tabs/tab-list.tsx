'use client';

import { type KeyboardEvent, type ReactNode, type RefObject, useContext } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, Key, Orientation, RefProps, ReorderOptions } from '../../core/props.js';
import { type TabListState, TabListStateContext } from '../../primitives/index.js';
import { isFromWithin } from '../../utils/is-element.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { MoveStatus, type MoveWatch } from '../../utils/move-status.js';
import type { ElementRender } from '../../utils/render-element.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { TabsSharedContext } from './tab-actions.js';
import { type ListKeyHandlers, TabListBase } from './tab-list-base.js';
import { type TabMenuIcons, type TabMenuItems, TabMenuOverlay } from './tab-menu.js';
import { TabOverflowMenu } from './tab-overflow-menu.js';
import type { TabRemoval } from './tab-removal.js';
import { type TabNameValidate, TabRenameOverlay } from './tab-rename.js';
import { type TabMove, useTabReorderKeys } from './tab-reorder.js';
import { useTabActions } from './use-tab-actions.js';

export type { TabMenuAction, TabMenuIcons, TabMenuItems } from './tab-menu.js';
export type { TabRemoval } from './tab-removal.js';
export type { TabNameValidate } from './tab-rename.js';
export type { TabMove } from './tab-reorder.js';

/** `scroll` lets an overflowing list scroll; `menu` collapses the tabs that do not fit into a menu. */
export type TabsListOverflow = 'scroll' | 'menu';

/** `default` is the list's own look; `line` asks for tabs marked only by a line under the selected one. */
export type TabsListVariant = 'default' | 'line';

/** The state a `TabsList` passes to `render` with its element's props. */
export interface TabsListRenderState {
  orientation: Orientation;
}

export interface TabsListProps extends BaseProps, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** The `TabsTrigger`s. */
  children?: ReactNode;
  /** Replaces the list's `<div>` with the caller's own, given its props and state. */
  render?: ElementRender<'div', TabsListRenderState> | undefined;
  /**
   * What a horizontal list does with tabs that do not fit: `scroll` (the default) or `menu`, which
   * keeps the selected tab and as many others as fit and lists the rest in a "more" menu.
   */
  overflow?: TabsListOverflow | undefined;
  /** The list's chrome. Defaults to `default`. */
  variant?: TabsListVariant | undefined;
  /**
   * Draws previous and next buttons beside a horizontal list that scrolls, at an edge hiding tabs.
   * The list takes the mouse wheel with or without them.
   */
  scrollButtons?: boolean | undefined;
  /**
   * Draws a decorative fade over each edge of a horizontal list that scrolls while that edge hides
   * tabs. Defaults to `false`.
   */
  showEdgeFades?: boolean | undefined;
  /**
   * Makes the tabs removable: a close mark on each and Delete or Backspace on the focused one. Called
   * with the key of the tab to remove.
   */
  onRemove?: ((key: Key) => void) | undefined;
  /** Enables close, close others and close all. Receives every removal request in place of `onRemove`. */
  onRemoveTabs?: ((request: TabRemoval) => void) | undefined;
  /** Ordinary content after a tab, outside selection and panel keys. Null adds nothing. */
  renderAfterTab?: ((key: Key) => ReactNode) | undefined;
  /** Draws an add button after the tabs. */
  onAdd?: (() => void) | undefined;
  /** Renames a tab from the name field that a double click, F2 or its menu opens in it. */
  onRename?: ((key: Key, name: string) => void) | undefined;
  /** Checks a new tab name as it is typed; a returned message refuses it. */
  validateName?: TabNameValidate | undefined;
  /** Makes the tabs reorderable by dragging and with Alt+Arrow keys; reports each move to `onMove`. */
  reorder?: Pick<ReorderOptions<TabMove>, 'onMove'> | undefined;
  /** Offers Duplicate in each tab's menu. */
  onDuplicate?: ((key: Key) => void) | undefined;
  /**
   * Gives each tab a menu of its actions, opened like a context menu: the entries of the tab `key`,
   * given the standard entries for the actions the list takes (rename, duplicate, moves, removal).
   */
  getMenuItems?: TabMenuItems | undefined;
  /**
   * Icons for standard menu actions. An icon replaces the action's own, `null` removes it. Entries the
   * caller adds take theirs from the entry.
   */
  menuIcons?: TabMenuIcons | undefined;
}

interface ListKeyOptions {
  state: TabListState<object> | null;
  listRef: RefObject<HTMLElement | null>;
  actions: Pick<ReturnType<typeof useTabActions>, 'removal' | 'rename' | 'reorder'>;
}

/**
 * Whether a key went to a tab of the list, rather than to a field inside one or into an overlay
 * opened from the list, whose keys React bubbles here.
 */
function isTabKey(event: KeyboardEvent<HTMLElement>) {
  return isFromWithin(event) && event.target.getAttribute('role') === 'tab';
}

/**
 * The list's keys on its focused tab: Delete and Backspace remove it, F2 renames it and Alt+Arrow
 * moves it, each while the owner takes that action.
 */
function useListKeys({ state, listRef, actions: { removal, rename, reorder } }: ListKeyOptions): {
  keys: ListKeyHandlers | null;
  moves: MoveWatch;
} {
  const { isDisabled } = useContext(TabsSharedContext);
  const { onReorderKey, moves } = useTabReorderKeys({ state, listRef, reorder });
  const focusedKey = () => {
    const key = state?.selectionManager.focusedKey ?? null;
    return key === null || isDisabled || state?.selectionManager.isDisabled(key) ? null : key;
  };
  const handlers: ListKeyHandlers = {};
  if (removal) {
    handlers.onKeyDown = (event) => {
      if (!isTabKey(event) || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
      const key = focusedKey();
      if (key === null) return;
      // A chord, such as Alt+Backspace or Shift+Delete, is the browser's or the system's.
      if (!isFreeEditKey(event.nativeEvent) || event.shiftKey) return;
      if (!removal.canRemove(key)) return;
      event.preventDefault();
      removal.remove(key);
    };
  }
  if (rename || onReorderKey) {
    handlers.onKeyDownCapture = (event) => {
      if (!isTabKey(event)) return;
      onReorderKey?.(event);
      const key = focusedKey();
      if (!rename || event.key !== 'F2' || key === null) return;
      if (!isFreeEditKey(event.nativeEvent)) return;
      event.preventDefault();
      rename.start(key);
    };
  }
  return { keys: Object.keys(handlers).length > 0 ? handlers : null, moves };
}

/**
 * The row (or column) of tabs. An overflowing list scrolls the selected tab toward its middle, or
 * collapses the tabs that do not fit into a "more" menu; it can draw scroll buttons, removable tabs
 * and an add button, rename and reorder its tabs, and give each tab a menu of its actions.
 */
export function TabsList({
  onRemove,
  onRemoveTabs,
  onRename,
  validateName,
  reorder,
  onDuplicate,
  getMenuItems,
  menuIcons,
  ref,
  ...rest
}: TabsListProps) {
  const state = useContext(TabListStateContext);
  const [listRef, setListRef] = useForwardedRef(ref);
  const actions = useTabActions({
    onRemove,
    onRemoveTabs,
    onRename,
    validateName,
    onReorder: reorder?.onMove,
    onDuplicate,
    getMenuItems,
    menuIcons,
  });
  const { keys, moves } = useListKeys({ state, listRef, actions });
  return (
    <TabListBase
      {...rest}
      {...{ actions, keys }}
      ref={setListRef}
      OverflowMenu={TabOverflowMenu}
      overlays={
        state ? (
          <>
            <TabRenameOverlay rename={actions.rename} state={state} listRef={listRef} />
            <TabMenuOverlay menu={actions.menu} state={state} />
            {actions.reorder ? <MoveStatus {...moves} /> : null}
          </>
        ) : null
      }
    />
  );
}
