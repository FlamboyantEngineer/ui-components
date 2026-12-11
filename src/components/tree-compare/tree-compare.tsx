'use client';

import { type KeyboardEvent, useCallback, useMemo } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps, ExpansionProps } from '../../core/events.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, historyStrings, structureStrings } from '../../core/strings/index.js';
import {
  type ComparedTreeRow,
  type CompareTreeNode,
  compareTrees,
  isSameTrees,
} from '../../utils/compare-trees.js';
import { requireDefined } from '../../utils/require-defined.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { useKeySet } from '../../utils/use-key-set.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Tree } from '../tree/tree.js';
import {
  TreeCompareHeader,
  treeCompareHooks as hooks,
  TreeCompareJump,
  type TreeCompareLabelRenderer,
  TreeCompareRowContent,
  TreeCompareToolbar,
} from './tree-compare-parts.js';
import {
  collectKeysAboveChanges,
  filterChangedRows,
  indexRows,
  nameRow,
} from './tree-compare-rows.js';
import { useTreeCompareNavigation } from './use-tree-compare-navigation.js';

export type { TreeCompareLabelRenderer, TreeCompareSide } from './tree-compare-parts.js';

export interface TreeCompareProps<T extends CompareTreeNode>
  extends BaseProps, AriaLabellingProps, ExpansionProps, RefProps<HTMLDivElement> {
  /** The left hierarchy, such as the earlier version. Ids are unique within each tree. */
  left: readonly T[];
  /** The right hierarchy, such as the later version. */
  right: readonly T[];
  /** Heads the left column. Defaults to the provider's `valueBefore` string. */
  leftLabel?: string | undefined;
  /** Heads the right column. Defaults to the provider's `valueAfter` string. */
  rightLabel?: string | undefined;
  /** Whether a node on both sides is unchanged. Defaults to comparing labels. */
  isEqual?: ((left: T, right: T) => boolean) | undefined;
  /** Draws a node's label in one side's cell. Defaults to its `label`. */
  renderLabel?: TreeCompareLabelRenderer<T> | undefined;
  /** Shows only the rows that differ and the rows above them, controlled. */
  changesOnly?: boolean | undefined;
  /** Whether only differences show at first, uncontrolled. */
  defaultChangesOnly?: boolean | undefined;
  /** Called when the reader turns "only differences" on or off. */
  onChangesOnlyChange?: ((changesOnly: boolean) => void) | undefined;
  /**
   * Whether the tree draws only the rows in view, as `Tree` takes it. By default it does above
   * 100 shown rows.
   */
  virtualized?: boolean | undefined;
}

type Row<T extends CompareTreeNode> = ComparedTreeRow<T>;

const readChildren = <T extends CompareTreeNode>(row: Row<T>) => row.children;

/**
 * The expanded rows, by default every row with a difference below it. Uncontrolled expansion
 * belongs to the compared trees: it starts over when `left` or `right` changes.
 */
function useCompareExpansion<T extends CompareTreeNode>(
  { rows, trees }: { rows: ReadonlyArray<Row<T>>; trees: object },
  props: ExpansionProps,
) {
  const { expandedKeys, defaultExpandedKeys, onExpandedChange } = props;
  const controlled = useKeySet(expandedKeys);
  const defaults = useKeySet(defaultExpandedKeys);
  const initial = useMemo(() => defaults ?? collectKeysAboveChanges(rows), [defaults, rows]);
  const [own, setOwn] = useStateFor(trees, initial);
  const setExpanded = (next: Set<Key>) => {
    if (!controlled) setOwn(next);
    onExpandedChange?.(next);
  };
  return [controlled ?? own, setExpanded] as const;
}

/** Everything the comparison draws: the aligned rows shown, the filter, expansion and navigation. */
function useTreeCompareModel<T extends CompareTreeNode>(props: TreeCompareProps<T>) {
  const { isEqual, changesOnly, defaultChangesOnly = false } = props;
  // Equal trees keep the comparison, so a parent that rebuilds its data keeps the expansion.
  const left = useEqualValue(props.left, isSameTrees);
  const right = useEqualValue(props.right, isSameTrees);
  // isEqual is read when the trees change: a host's new function alone, such as an inline
  // callback, does not compare them again (UIC-TREE-COMPARE-3.3).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- isEqual is deliberately not a dependency, see above.
  const comparison = useMemo(() => compareTrees(left, right, { isEqual }), [left, right]);
  const trees = useMemo(() => ({ left, right }), [left, right]);
  const [isFiltered, setFiltered] = useControllableState(
    changesOnly,
    defaultChangesOnly,
    props.onChangesOnlyChange,
  );
  const rows = useMemo(
    () => (isFiltered ? filterChangedRows(comparison.rows) : comparison.rows),
    [comparison, isFiltered],
  );
  const index = useMemo(() => indexRows(rows), [rows]);
  const [expanded, setExpanded] = useCompareExpansion({ rows: comparison.rows, trees }, props);
  const navigation = useTreeCompareNavigation({
    index,
    expandedKeys: expanded,
    setExpandedKeys: setExpanded,
  });
  const { counts } = comparison;
  return {
    rows,
    counts,
    hasChanges: counts.added + counts.removed + counts.changed + counts.moved > 0,
    isFiltered,
    setFiltered,
    expanded,
    setExpanded,
    navigation,
    /** A moved row goes to its other position; a row with child rows expands or collapses. */
    onAction: (key: Key) => {
      const row = index.byId.get(key);
      if (row?.counterpartId !== undefined) navigation.reveal(row.counterpartId);
      else if (row && row.children.length > 0) {
        const next = new Set(expanded);
        if (!next.delete(key)) next.add(key);
        setExpanded(next);
      }
    },
    /** F7 steps to the next difference and Shift+F7 to the previous one. */
    onItemKeyDown: (_row: Row<T>, event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'F7') return false;
      navigation.step(event.shiftKey ? -1 : 1);
      return true;
    },
  };
}

/**
 * The tree's row callbacks, the same from one render to the next so expanding a row or moving
 * focus draws only the rows that change: the name reads the strings, the label the host's
 * `renderLabel`, and a moved row's button the latest reveal when pressed.
 */
function useTreeCompareRowCallbacks<T extends CompareTreeNode>(
  renderLabel: TreeCompareLabelRenderer<T> | undefined,
  reveal: (key: Key) => void,
) {
  const strings = useText(commonStrings, historyStrings, structureStrings);
  const latestReveal = useLatest(reveal);
  const getTextValue = useCallback((row: Row<T>) => nameRow(row, strings), [strings]);
  const renderRow = useCallback(
    (row: Row<T>, state: { isExpanded: boolean }) => (
      <TreeCompareRowContent row={row} isExpanded={state.isExpanded} renderLabel={renderLabel} />
    ),
    [renderLabel],
  );
  const renderActions = useCallback(
    (row: Row<T>) =>
      row.counterpartId === undefined ? null : (
        <TreeCompareJump
          isOldPosition={row.right === undefined}
          onPress={() => latestReveal.current(requireDefined(row.counterpartId))}
        />
      ),
    [latestReveal],
  );
  return { getTextValue, renderLabel: renderRow, renderActions };
}

/**
 * Two hierarchies aligned row by row on React Aria's tree through `Tree`: each row shows a node's
 * left and right versions side by side, marked added, removed, changed or moved, with one
 * expansion for both sides, a filter that keeps only differences, steps between differences, links
 * between a moved node's two positions and a summary of the counts.
 */
export function TreeCompare<T extends CompareTreeNode>(props: TreeCompareProps<T>) {
  const strings = useText(commonStrings, historyStrings, structureStrings);
  const model = useTreeCompareModel(props);
  const { navigation, rows, counts, hasChanges, isFiltered, setFiltered } = model;
  const { expanded, setExpanded, onAction, onItemKeyDown } = model;
  const { onFocus, step, handleRef, reveal } = navigation;
  const { className, id, ref, leftLabel, rightLabel, virtualized } = props;
  const rowCallbacks = useTreeCompareRowCallbacks(props.renderLabel, reveal);
  const {
    'aria-label': label,
    'aria-labelledby': labelledBy,
    'aria-describedby': describedBy,
    'aria-details': details,
  } = props;
  return (
    <div
      {...hooks.root({ className, props, data: { changesOnly: isFiltered } })}
      id={id}
      ref={ref}
      onFocus={onFocus}
    >
      <TreeCompareToolbar
        counts={counts}
        changesOnly={isFiltered}
        onChangesOnlyChange={setFiltered}
        hasChanges={hasChanges}
        onStep={step}
      />
      <TreeCompareHeader
        leftLabel={leftLabel ?? strings.valueBefore}
        rightLabel={rightLabel ?? strings.valueAfter}
      />
      <Tree
        aria-label={label ?? (labelledBy ? undefined : strings.treeComparison)}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-details={details}
        handleRef={handleRef}
        virtualized={virtualized}
        className={hooks.slotClass('tree')}
        items={rows}
        getChildren={readChildren}
        {...rowCallbacks}
        expandedKeys={expanded}
        onExpandedChange={setExpanded}
        onAction={onAction}
        onItemKeyDown={onItemKeyDown}
        emptyState={strings.treeNoDifferences}
      />
    </div>
  );
}
