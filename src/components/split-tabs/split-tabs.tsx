'use client';

import { type ReactNode, type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { SplitView } from '../split-view/split-view.js';
import { type TabDragScope, TabDragScopeContext, type TabsSize } from '../tabs/tabs.js';
import { type SplitTabsGroupShared, SplitTabsGroupView } from './split-tabs-group.js';
import { splitTabsHooks as hooks } from './split-tabs-hooks.js';
import {
  findSplitTabsGroup,
  listSplitTabsGroups,
  moveSplitTab,
  removeSplitTabs,
  resizeSplitTabs,
  resolveSplitTabsSizes,
  selectSplitTab,
  type SplitTabsMove,
  type SplitTabsNode,
  type SplitTabsSplit,
} from './split-tabs-layout.js';

export type { SplitTabsNode } from './split-tabs-layout.js';
export { listSplitTabsGroups } from './split-tabs-layout.js';

export interface SplitTabsProps extends BaseProps, RefProps<HTMLDivElement> {
  /** The views and their tabs (controlled). */
  layout?: SplitTabsNode | undefined;
  /** The initial views and tabs when uncontrolled. */
  defaultLayout?: SplitTabsNode | undefined;
  /** Receives the layout after every move, selection, resize and removal. */
  onLayoutChange?: ((layout: SplitTabsNode) => void) | undefined;
  /** Names the views' tab lists; with several views each name adds the view's place. */
  'aria-label'?: string | undefined;
  /** A tab's label, from its key. */
  renderTab: (key: Key) => ReactNode;
  /** A tab's content, from its key. */
  renderPanel: (key: Key) => ReactNode;
  /** Shown in a view that has no tabs left. */
  emptyState?: ReactNode;
  /** Makes tabs closable; receives the keys of the tabs closed, after the layout drops them. */
  onRemove?: ((keys: readonly Key[]) => void) | undefined;
  /** Tab block size. Defaults to `md`. */
  size?: TabsSize | undefined;
}

interface NodeViewProps {
  node: SplitTabsNode;
  /** The views before this node, to number its views. */
  firstIndex: number;
  shared: SplitTabsGroupShared & { onResize: (resize: { id: string; sizes: number[] }) => void };
}

const emptyLayout: SplitTabsNode = { type: 'group', id: 'view', tabs: [] };

/** A split's panes, sized from the layout and resized live while a separator drags. */
function SplitNodeView({ node, firstIndex, shared }: NodeViewProps & { node: SplitTabsSplit }) {
  const [live, setLive] = useState<number[] | null>(null);
  const panes = useMemo(() => node.children.map((child) => ({ id: child.id })), [node.children]);
  const counts = node.children.map((child) => listSplitTabsGroups(child).length);
  const children = node.children.map((child, index) => (
    <NodeView
      key={child.id}
      node={child}
      firstIndex={firstIndex + counts.slice(0, index).reduce((sum, count) => sum + count, 0)}
      shared={shared}
    />
  ));
  return (
    <SplitView
      {...hooks.slot('split', { orientation: node.orientation })}
      orientation={node.orientation}
      panes={panes}
      sizes={live ?? resolveSplitTabsSizes(node)}
      onSizesChange={setLive}
      onSizesChangeEnd={(sizes) => {
        setLive(null);
        shared.onResize({ id: node.id, sizes });
      }}
      onSizesChangeCancel={() => setLive(null)}
    >
      {children}
    </SplitView>
  );
}

function NodeView({ node, firstIndex, shared }: NodeViewProps) {
  return node.type === 'group' ? (
    <SplitTabsGroupView group={node} index={firstIndex + 1} shared={shared} />
  ) : (
    <SplitNodeView node={node} firstIndex={firstIndex} shared={shared} />
  );
}

/** Focuses the tab `key` once a move draws it in its new view, as a menu move leaves focus behind. */
function useFocusMovedTab(root: RefObject<HTMLElement | null>, layout: SplitTabsNode) {
  const [pending, setPending] = useState<Key | null>(null);
  useLayoutEffect(() => {
    if (pending === null) return undefined;
    const find = () =>
      [...(root.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])].find(
        (tab) => tab.getAttribute('data-key') === toCollectionKey(pending),
      );
    const view = getOwnerWindow(root.current);
    // A closing menu hands focus back after this commit; take it on the next frame.
    const frame = view.requestAnimationFrame(() => {
      find()?.focus();
      setPending(null);
    });
    return () => view.cancelAnimationFrame(frame);
  }, [pending, root, layout]);
  return setPending;
}

/**
 * Tabs in views that sit side by side or stacked. Tabs drag between views, onto a view's edge to
 * split it, and reorder within a view; each tab's menu splits and moves it from the keyboard.
 */
export function SplitTabs({
  layout: controlled,
  defaultLayout = emptyLayout,
  onLayoutChange,
  renderTab,
  renderPanel,
  emptyState,
  onRemove,
  size,
  className,
  ref,
  'aria-label': label,
  ...rest
}: SplitTabsProps) {
  const [layout, setLayout] = useControllableState(controlled, defaultLayout, onLayoutChange);
  const rootRef = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRefs(rootRef, ref);
  const draggingKey = useRef<Key | null>(null);
  const scope = useMemo<TabDragScope>(() => ({ draggingKey }), []);
  const focusTab = useFocusMovedTab(rootRef, layout);
  const shared = {
    layout,
    label,
    viewCount: listSplitTabsGroups(layout).length,
    size,
    draggingKey,
    renderTab,
    renderPanel,
    emptyState,
    onMove: (move: SplitTabsMove) => {
      const next = moveSplitTab(layout, move);
      if (next === layout) return;
      // A tab whose view changes leaves its drag source behind, which may never hear the drag end.
      draggingKey.current = null;
      const moved =
        findSplitTabsGroup(layout, move.key)?.id !== findSplitTabsGroup(next, move.key)?.id;
      setLayout(next);
      if (moved) focusTab(move.key);
    },
    onSelect: (key: Key) => setLayout(selectSplitTab(layout, key)),
    onRemove:
      onRemove &&
      ((keys: readonly Key[]) => {
        setLayout(removeSplitTabs(layout, keys));
        onRemove(keys);
      }),
    onResize: (resize: { id: string; sizes: number[] }) =>
      setLayout(resizeSplitTabs(layout, resize)),
  };
  return (
    <TabDragScopeContext value={scope}>
      <div {...rest} ref={mergedRef} {...hooks.root({ className, props: rest })}>
        <NodeView node={layout} firstIndex={0} shared={shared} />
      </div>
    </TabDragScopeContext>
  );
}
