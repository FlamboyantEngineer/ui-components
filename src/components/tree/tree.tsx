'use client';

import { type ReactNode, useContext } from 'react';
import { Tree as AriaTree, useDragAndDrop } from '../../primitives/index.js';
import { containedListWidth } from '../../utils/contained-width.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { MeasuredListVirtualizer } from '../../utils/measured-list-virtualizer.js';
import { memoizeCollection } from '../../utils/memoize-collection.js';
import { MoveStatus } from '../../utils/move-status.js';
import { keepPrimaryKeys, PrimaryActionKeysContext } from '../../utils/primary-action-keys.js';
import { useCollectionDragAndDrop } from '../../utils/use-collection-drag-and-drop.js';
import { useKeptCollectionAttributes } from '../../utils/use-kept-collection-attributes.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useRemountedCollection } from '../../utils/use-remounted-collection.js';
import { armHandleDrag, yieldDragToControl } from '../drag-handle/drag-handle.js';
import { FilterMatchProvider } from '../text-match/text-match.js';
import { createTreeAriaKeys } from './tree-aria-keys.js';
import { treeHooks as hooks } from './tree-hooks.js';
import { TreeEmptyState } from './tree-item.js';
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
  TreeStatus,
  TreeVariant,
} from './tree-props.js';
export type { TreeLoads } from './use-tree-loads.js';
export { useTreeLoads } from './use-tree-loads.js';

/** Marks the filter's terms in the rows, accents ignored as the filter ignores them. */
function TreeTextMatch({
  filterText,
  children,
}: {
  filterText?: string | undefined;
  children: ReactNode;
}) {
  return (
    <FilterMatchProvider query={filterText} ignoreAccents isInherited={filterText === undefined}>
      {children}
    </FilterMatchProvider>
  );
}

/** Draws the loading or empty notice of a tree without rows, when it has one. */
function createEmptyRender(isLoading: boolean, emptyState: ReactNode) {
  if (!isLoading && isEmptyNode(emptyState)) return undefined;
  return () => <TreeEmptyState isLoading={isLoading} emptyState={emptyState} />;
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
  const { isLoading, emptyState, disabledKeys } = state;
  const ariaKeys = createTreeAriaKeys({
    selection: selection.props,
    expansion,
    disabledKeys,
    onAction: keys.onAction,
  });
  const drag = useCollectionDragAndDrop(dragAndDrop, reordering !== null);
  const { dragAndDropHooks } = useDragAndDrop<T>(drag.options);
  // Turning virtualization on or off, or reordering on for the first time, mounts React Aria's
  // tree afresh; the focused row and the reader's place carry over (UIC-TREE-4.5).
  const { attachRef } = useRemountedCollection<HTMLDivElement>({
    mode: `${root.rowHeight === null} ${drag.hasHooks}`,
    measuresRows: root.data.measuredRows,
    layoutRef: root.layoutRef,
  });
  const ref = useMergedRefs(attachRef, useKeptCollectionAttributes<HTMLDivElement>(aria), root.ref);
  const tree = (
    <AriaTree
      key={String(drag.hasHooks)}
      {...aria}
      {...ariaKeys}
      {...hooks.root({ className: root.className, props: aria, data: root.data })}
      ref={ref}
      style={root.rowHeight === null ? undefined : containedListWidth}
      items={shown ? undefined : items}
      dependencies={model.dependencies}
      renderEmptyState={createEmptyRender(isLoading, emptyState)}
      dragAndDropHooks={dragAndDropHooks}
      render={(domProps) => (
        <div
          {...keepPrimaryKeys(domProps, isBoundary)}
          // An empty loading tree holds the loading status, which a busy ancestor would hold back.
          aria-busy={
            (isLoading && !('data-empty' in domProps && domProps['data-empty'])) || undefined
          }
          onFocusCapture={root.onFocusCapture}
          onKeyDownCapture={(event) => {
            keys.onKeyDownCapture(event);
            if (!event.isPropagationStopped())
              keepPrimaryKeys(domProps, isBoundary).onKeyDownCapture?.(event);
          }}
          // With handle drags only a press on a row's handle makes that row draggable.
          onPointerDownCapture={(event) => {
            if (reordering?.isHandleDrag) armHandleDrag(event);
            else yieldDragToControl(event);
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
  return (
    <>
      <MeasuredListVirtualizer
        layoutRef={root.layoutRef}
        height={root.rowHeight}
        isMeasured={root.data.measuredRows}
      >
        {matched}
      </MeasuredListVirtualizer>
      {reordering ? <MoveStatus {...model.moves} /> : null}
    </>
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
