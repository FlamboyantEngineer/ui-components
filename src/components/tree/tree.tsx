'use client';

import { type ReactNode, type Ref, useContext, useImperativeHandle, useState } from 'react';
import {
  ListLayout,
  Tree as AriaTree,
  useDragAndDrop,
  Virtualizer,
} from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { memoizeCollection } from '../../utils/memoize-collection.js';
import { PrimaryActionKeysContext } from '../../utils/primary-action-keys.js';
import { useCarriedFocus } from '../../utils/use-carried-focus.js';
import { useCarriedScroll } from '../../utils/use-carried-scroll.js';
import { useCollectionDragAndDrop } from '../../utils/use-collection-drag-and-drop.js';
import type { RevealLayout } from '../../utils/use-collection-handle.js';
import { useKeptCollectionAttributes } from '../../utils/use-kept-collection-attributes.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { armHandleDrag } from '../drag-handle/drag-handle.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import { createTreeAriaKeys } from './tree-aria-keys.js';
import { treeHooks as hooks } from './tree-hooks.js';
import { TreeEmptyState } from './tree-item.js';
import { keepTreePrimaryKeys } from './tree-primary-keys.js';
import type { TreeItemData, TreeProps } from './tree-props.js';
import { useTreeChildren } from './tree-section.js';
import { useTreeModel } from './use-tree-model.js';

export type {
  TreeCurrentMark,
  TreeExpandGlyph,
  TreeHandle,
  TreeItemData,
  TreeItemState,
  TreeLoadContext,
  TreeMarks,
  TreeNewMark,
  TreeProps,
  TreeSectionData,
  TreeSelectedMark,
  TreeSize,
  TreeVariant,
} from './tree-props.js';
export type { TreeLoads } from './use-tree-loads.js';
export { useTreeLoads } from './use-tree-loads.js';

/** A virtualized tree's row height, which its section heading rows take too, fixed or estimated. */
const toLayoutOptions = (rowHeight: number, { measuredRows }: { measuredRows: boolean }) =>
  measuredRows
    ? { estimatedRowHeight: rowHeight, estimatedHeadingHeight: rowHeight }
    : { rowHeight, headingHeight: rowHeight };

/** The layout a virtualized tree draws with, handed to the tree's handle, which places rows by it. */
function useRevealLayout(layoutRef: Ref<RevealLayout>) {
  const [layout] = useState(() => new ListLayout());
  useImperativeHandle(layoutRef, () => layout, [layout]);
  return layout;
}

/** Carries the focused row and the scroll offset over the tree mounting afresh for another `mode`. */
function useCarriedTree(mode: string) {
  return useMergedRefs(
    useCarriedFocus<HTMLDivElement>(mode),
    useCarriedScroll<HTMLDivElement>(mode),
  );
}

/** Marks the filter's terms in the rows, accents ignored as the filter ignores them. */
function TreeTextMatch({
  filterText,
  children,
}: {
  filterText?: string | undefined;
  children: ReactNode;
}) {
  return (
    <TextMatchProvider query={filterText} ignoreAccents isInherited={filterText === undefined}>
      {children}
    </TextMatchProvider>
  );
}

/** The Tree itself, which `Tree` memoizes. */
function TreeElement<T extends TreeItemData>(props: TreeProps<T>) {
  const isBoundary = useContext(PrimaryActionKeysContext);
  const {
    root,
    aria,
    state,
    items,
    shown,
    expansion,
    selection,
    reordering,
    dragAndDrop,
    keys,
    ...model
  } = useTreeModel(props);
  const children = useTreeChildren(shown, model.renderItem, model.dependencies);
  const layout = useRevealLayout(root.layoutRef);
  const { isLoading, emptyState, disabledKeys } = state;
  const ariaKeys = createTreeAriaKeys({
    selection: selection.props,
    expansion,
    disabledKeys,
    onAction: keys.onAction,
  });
  const hasEmptyState = isLoading || !isEmptyNode(emptyState);
  const drag = useCollectionDragAndDrop(dragAndDrop, reordering !== null);
  const { dragAndDropHooks } = useDragAndDrop<T>(drag.options);
  // Turning virtualization on or off, or reordering on for the first time, mounts React Aria's
  // tree afresh.
  const carried = useCarriedTree(`${root.rowHeight === null} ${drag.hasHooks}`);
  const described = useKeptCollectionAttributes<HTMLDivElement>(aria);
  const ref = useMergedRefs(carried, described, root.ref);
  const tree = (
    <AriaTree
      key={String(drag.hasHooks)}
      {...aria}
      {...ariaKeys}
      {...hooks.root({ className: root.className, props: aria, data: root.data })}
      ref={ref}
      items={shown ? undefined : items}
      dependencies={model.dependencies}
      renderEmptyState={
        hasEmptyState
          ? () => <TreeEmptyState isLoading={isLoading} emptyState={emptyState} />
          : undefined
      }
      dragAndDropHooks={dragAndDropHooks}
      render={(domProps) => (
        <div
          {...keepTreePrimaryKeys(domProps, isBoundary)}
          // An empty loading tree holds the loading status, which a busy ancestor would hold back.
          aria-busy={
            (isLoading && !('data-empty' in domProps && domProps['data-empty'])) || undefined
          }
          onFocusCapture={root.onFocusCapture}
          onKeyDownCapture={(event) => {
            keys.onKeyDownCapture(event);
            if (!event.isPropagationStopped())
              keepTreePrimaryKeys(domProps, isBoundary).onKeyDownCapture?.(event);
          }}
          // With handle drags only a press on a row's handle makes that row draggable.
          onPointerDownCapture={(event) => {
            if (reordering?.isHandleDrag) armHandleDrag(event);
            domProps.onPointerDownCapture?.(event);
          }}
        />
      )}
    >
      {children}
    </AriaTree>
  );
  // Always drawn, so a filter starting or ending keeps the tree mounted; without one it passes through.
  const matched = <TreeTextMatch filterText={props.filterText}>{tree}</TreeTextMatch>;
  if (root.rowHeight === null) return matched;
  return (
    <Virtualizer layout={layout} layoutOptions={toLayoutOptions(root.rowHeight, root.data)}>
      {matched}
    </Virtualizer>
  );
}

/**
 * A hierarchy of rows built on React Aria's `Tree`: expand and collapse, selection with optional
 * checkboxes and propagation, keyboard navigation and typeahead, filtering, link rows, optional
 * persisted expansion, children loaded on demand, loading and empty notices, an actions slot per
 * row, in-place renaming, opt-in reordering and category sections under heading rows. Items are plain data; render callbacks draw them.
 *
 * Memoized: a parent render with the same props renders no row (UIC-TREE-4.7), so `items` and callbacks
 * should keep their identity between renders.
 */
export const Tree = memoizeCollection(TreeElement);
