'use client';

import {
  Fragment,
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useControllableState } from '../../core/controllable-state.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { isFocusLost } from '../../utils/composed-focus.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useFocusRecovery } from '../../utils/use-focus-recovery.js';
import { useIsClient } from '../../utils/use-is-client.js';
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
  resolveSplitTabsSelection,
  resolveSplitTabsSizes,
  selectSplitTab,
  type SplitTabsMove,
  type SplitTabsNode,
  type SplitTabsSplit,
} from './split-tabs-layout.js';
import { type SplitTabsViewPlaces, useSplitTabsViewPlaces } from './split-tabs-views.js';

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
  /** Starts the element ids of the surface's panes, which layouts of other surfaces may share. */
  idPrefix: string;
  /** Draws what a view's slot holds before the page is hydrated. */
  renderInPlace: ((id: string) => ReactNode) | null;
  places: SplitTabsViewPlaces | null;
  onResize: (resize: { id: string; sizes: number[] }) => void;
}

const emptyLayout: SplitTabsNode = { type: 'group', id: 'view', tabs: [] };

/** A split's panes, sized from the layout and resized live while a separator drags. */
function SplitNodeView({ node, ...tree }: NodeViewProps & { node: SplitTabsSplit }) {
  const { idPrefix } = tree;
  const [live, setLive] = useState<number[] | null>(null);
  const panes = useMemo(() => {
    // Many views share a split, so each may shrink to half its equal share.
    const minSize = Math.min(10, 50 / node.children.length);
    return node.children.map((child) => ({ id: `${idPrefix}${child.id}`, minSize }));
  }, [node.children, idPrefix]);
  return (
    <SplitView
      {...hooks.slot('split', { orientation: node.orientation })}
      orientation={node.orientation}
      panes={panes}
      sizes={live ?? resolveSplitTabsSizes(node)}
      onSizesChange={setLive}
      onSizesChangeEnd={(sizes) => {
        setLive(null);
        tree.onResize({ id: node.id, sizes });
      }}
      onSizesChangeCancel={() => setLive(null)}
    >
      {node.children.map((child) => (
        <NodeView key={child.id} node={child} {...tree} />
      ))}
    </SplitView>
  );
}

/** A node's place in the tree: a split, or the slot that holds a view's element. */
function NodeView({ node, ...tree }: NodeViewProps) {
  if (node.type === 'split') return <SplitNodeView node={node} {...tree} />;
  const { places, renderInPlace } = tree;
  return (
    // Another view in the same place gets a slot of its own.
    <div key={node.id} ref={places?.get(node.id).slotRef} {...hooks.slot('slot')}>
      {renderInPlace ? <div {...hooks.slot('view')}>{renderInPlace(node.id)}</div> : null}
    </div>
  );
}

/** What takes focus once the layout is drawn: a tab, or the body of a view left without tabs. */
interface FocusRequest {
  /** The tab to focus; without one, the empty view's body. */
  key?: Key | undefined;
  /** Leaves focus that still sits somewhere where it is. */
  onlyLost: boolean;
}

/** The tab `key` among the surface's views, or the body of a view without tabs when there is none. */
function findFocusTarget(root: HTMLElement | null, key: Key | undefined) {
  if (key === undefined) return root?.querySelector<HTMLElement>(`.${hooks.slotClass('body')}`);
  const tabs = root?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [];
  return [...tabs].find((tab) => tab.getAttribute('data-key') === toCollectionKey(key));
}

/** Focuses the requested tab or body once a move or a removal draws it, as both leave focus behind. */
function useFocusRequest(root: RefObject<HTMLElement | null>, layout: SplitTabsNode) {
  const [pending, setPending] = useState<FocusRequest | null>(null);
  useLayoutEffect(() => {
    if (pending === null) return undefined;
    const view = getOwnerWindow(root.current);
    // A closing menu hands focus back after this commit; take it on the next frame.
    const frame = view.requestAnimationFrame(() => {
      if (root.current && (!pending.onlyLost || isFocusLost(root.current)))
        findFocusTarget(root.current, pending.key)?.focus();
      setPending(null);
    });
    return () => view.cancelAnimationFrame(frame);
  }, [pending, root, layout]);
  return setPending;
}

/**
 * What takes the focus a view loses as removing `keys` empties it: the selected tab of the view
 * before it (after it, for the first), else the body of the empty view that stays. `null` when the
 * view keeps tabs, whose list then keeps focus itself.
 */
function findFocusAfterRemoval(
  layout: SplitTabsNode,
  next: SplitTabsNode,
  keys: readonly Key[],
): FocusRequest | null {
  const groups = listSplitTabsGroups(layout);
  const index = groups.findIndex((group) => group.tabs.some((key) => keys.includes(key)));
  if (index === -1 || !groups[index]?.tabs.every((key) => keys.includes(key))) return null;
  const left = listSplitTabsGroups(next).filter((group) => group.tabs.length > 0);
  const beside = left[Math.max(0, index - 1)];
  return { key: beside && resolveSplitTabsSelection(beside), onlyLost: true };
}

/**
 * When the host closes the view holding focus, focus moves to the selected tab of the view that took
 * its tabs, else of the view beside it.
 */
function useViewFocusRecovery(root: RefObject<HTMLElement | null>, layout: SplitTabsNode) {
  const previous = useRef(layout);
  useFocusRecovery(root, (lost) => {
    const tab = lost.closest(`.${hooks.slotClass('group')}`)?.querySelector('[role="tab"]');
    const key = tab?.getAttribute('data-key');
    const closed = listSplitTabsGroups(previous.current).find((group) =>
      group.tabs.some((entry) => toCollectionKey(entry) === key),
    );
    const groups = listSplitTabsGroups(layout);
    // A view that stays keeps focus itself, in its tab list.
    if (!closed || groups.some((group) => group.id === closed.id)) return null;
    const heir = groups.find((group) => group.tabs.some((entry) => closed.tabs.includes(entry)));
    const target = heir
      ? resolveSplitTabsSelection(heir)
      : findFocusAfterRemoval(previous.current, layout, closed.tabs)?.key;
    return findFocusTarget(root.current, target);
  });
  useLayoutEffect(() => {
    previous.current = layout;
  }, [layout]);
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
  const requestFocus = useFocusRequest(rootRef, layout);
  useViewFocusRecovery(rootRef, layout);
  const groups = listSplitTabsGroups(layout);
  const places = useSplitTabsViewPlaces(groups.map((group) => group.id));
  const isClient = useIsClient();
  const idPrefix = `${useId()}-`;
  const shared: SplitTabsGroupShared = {
    layout,
    label,
    viewCount: groups.length,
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
      if (moved) requestFocus({ key: move.key, onlyLost: false });
    },
    onSelect: (key: Key) => setLayout(selectSplitTab(layout, key)),
    onRemove:
      onRemove &&
      ((keys: readonly Key[]) => {
        const next = removeSplitTabs(layout, keys);
        const root = rootRef.current;
        const isFocusHeld = root !== null && !isFocusLost(root);
        setLayout(next);
        if (isFocusHeld) requestFocus(findFocusAfterRemoval(layout, next, keys));
        onRemove(keys);
      }),
  };
  const views = new Map(
    groups.map((group, index) => [
      group.id,
      <SplitTabsGroupView key={group.id} group={group} index={index + 1} shared={shared} />,
    ]),
  );
  return (
    <TabDragScopeContext value={scope}>
      <div {...rest} ref={mergedRef} {...hooks.root({ className, props: rest })}>
        <NodeView
          node={layout}
          idPrefix={idPrefix}
          renderInPlace={isClient ? null : (id) => views.get(id)}
          places={isClient ? places : null}
          onResize={(resize) => setLayout(resizeSplitTabs(layout, resize))}
        />
        {isClient
          ? [...views].map(([id, view]) => (
              <Fragment key={id}>{createPortal(view, places.get(id).element)}</Fragment>
            ))
          : null}
      </div>
    </TabDragScopeContext>
  );
}
