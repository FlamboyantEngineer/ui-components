'use client';

import { type ComponentType, type JSX, type ReactNode, useContext } from 'react';
import {
  TabList as AriaTabList,
  TabListStateContext,
  TabsContext,
  useSlottedContext,
} from '../../primitives/index.js';
import { mergeProps } from '../../utils/merge-props.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useIndicatorRelease } from '../../utils/use-indicator-release.js';
import { type TabActions, TabActionsContext } from './tab-actions.js';
import { TabBar } from './tab-bar.js';
import { tabsHooks as hooks } from './tab-hooks.js';
import type { TabsListProps } from './tab-list.js';
import { resolveTabListParts, useTabListLayout } from './tab-list-layout.js';
import {
  TabListCollection,
  TabListParts,
  TabListStateSync,
  useTabListParts,
  withTabActionEvents,
} from './tab-list-parts.js';
import type { TabOverflowMenuProps } from './tab-overflow-menu.js';

/** The props of a list whose tabs are only selected. */
export type PlainTabsListProps = Omit<
  TabsListProps,
  | 'overflow'
  | 'onRemove'
  | 'onRemoveTabs'
  | 'onRename'
  | 'validateName'
  | 'reorder'
  | 'onDuplicate'
  | 'getMenuItems'
  | 'menuIcons'
>;

interface TabListBaseProps extends PlainTabsListProps, Pick<TabsListProps, 'overflow'> {
  /** What the list lets its tabs do. */
  actions: TabActions;
  /** The list's own keys on its focused tab. */
  keys?: ListKeyHandlers | null | undefined;
  /** What the actions draw over the list, such as a name field. */
  overlays?: ReactNode;
  OverflowMenu?: ComponentType<TabOverflowMenuProps> | undefined;
}

export type ListKeyHandlers = Pick<JSX.IntrinsicElements['div'], 'onKeyDown' | 'onKeyDownCapture'>;

/**
 * Adds the list's keys to its element, which React Aria keeps its own keyboard handling on. A
 * list with neither keys nor actions keeps `render` as it is.
 */
function renderListKeys(
  render: TabsListProps['render'],
  keys: ListKeyHandlers | null,
  hasActions: boolean,
): TabsListProps['render'] {
  if (!keys && !hasActions) return render;
  const handlers = keys ?? {};
  return (props, state) => {
    const merged = mergeProps(props, handlers);
    if (hasActions) {
      delete merged['aria-orientation'];
      merged.role = 'group';
    }
    const forwarded = hasActions ? withTabActionEvents(merged) : merged;
    return render ? render(forwarded, state) : <div {...forwarded} />;
  };
}

const indicatorSelector = `.${hooks.slotClass('indicator')}`;

/**
 * The list behind `TabsList` and `PlainTabsList`: its layout, collection and parts. The caller hands
 * in what its tabs can do, so a list that offers nothing brings none of it in.
 */
export function TabListBase({
  overflow = 'scroll',
  variant = 'default',
  scrollButtons = false,
  showEdgeFades = false,
  onAdd,
  renderAfterTab,
  className,
  ref,
  actions,
  keys = null,
  overlays,
  OverflowMenu,
  ...rest
}: TabListBaseProps) {
  const state = useContext(TabListStateContext);
  const orientation = useSlottedContext(TabsContext)?.orientation ?? 'horizontal';
  const shape = resolveTabListParts({ orientation, overflow, scrollButtons, showEdgeFades });
  const { isMenu, isStrip, hasButtons, hasFades, hasEdges } = shape;
  const [listRef, setListRef] = useForwardedRef(ref);
  useIndicatorRelease(listRef, indicatorSelector);
  const { model: parts, contents } = useTabListParts(state, renderAfterTab);
  const { menuMode, menu, scroll, elementRef, overflowing } = useTabListLayout(listRef, {
    state,
    parts,
    setListRef,
    orientation,
    isMenu,
    isStrip,
  });
  // React Aria builds the collection from a hidden render of the list, which draws no parts.
  if (!state) return <TabListCollection {...rest} actions={actions} />;

  const list = (
    <TabListParts
      {...{ model: parts, contents, listRef, label: rest }}
      visible={menu.visibleParts}
      tabKeys={menu.visibleKeys}
    >
      <AriaTabList
        {...mergeProps(rest, { onScroll: hasEdges ? scroll.syncOverflow : undefined })}
        render={renderListKeys(rest.render, keys, Boolean(parts))}
        ref={elementRef}
        {...hooks.slot('list', { overflowing, variant }, className)}
      />
    </TabListParts>
  );
  // The overlays keep their place whether or not a bar wraps the list, so a presentation change
  // that adds or drops the bar keeps a rename's draft, message and focus.
  return (
    <TabActionsContext value={actions}>
      {isMenu || hasEdges || onAdd ? (
        <TabBar
          {...{ state, orientation, hasButtons, hasFades, menu, onAdd, scroll, OverflowMenu }}
          isMenu={menuMode}
          hasActions={Boolean(parts)}
        >
          {list}
        </TabBar>
      ) : (
        list
      )}
      <TabListStateSync state={state} listRef={listRef} />
      {overlays}
    </TabActionsContext>
  );
}
