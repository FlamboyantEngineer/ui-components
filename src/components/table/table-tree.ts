import type { Key } from '../../core/props.js';
import { mapTree } from '../../utils/map-tree.js';
import type { TableRow } from './table-rows.js';

/** The edge of the body a pinned row stays at. */
export type TableRowPin = 'top' | 'bottom';

/** A row with the child rows the table presents under it, keyed by the row's id. */
export interface TableNode<T> {
  id: Key;
  row: T;
  children: readonly TableNode<T>[];
  /** The edge a pinned row stays at; a pinned row draws without child or detail rows. */
  pin?: TableRowPin | undefined;
}

/** Reads a row's child rows; without one every row is a leaf. */
export type TableChildRows<T> = ((row: T) => readonly T[] | null | undefined) | undefined;

/** Whether two lists hold the same items in the same order. */
function isSameList<T>(left: readonly T[], right: readonly T[]): boolean {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

/**
 * The node itself when its children are the ones it holds, else a copy with the new children. A
 * kept node keeps its identity, so the rows drawn from it are not drawn again (UIC-TABLE-2.11).
 */
function withChildren<T>(node: TableNode<T>, children: readonly TableNode<T>[]): TableNode<T> {
  return isSameList(node.children, children) ? node : { ...node, children };
}

/** The node each row object was built into last, so a row that did not change keeps its node. */
export type TableNodeCache<T extends TableRow> = WeakMap<T, TableNode<T>>;

/**
 * The rows as nodes, each holding its child rows as nodes, depth first. A row object built before
 * with the same child nodes keeps its node from `cache`, so React Aria keeps the row it drew from
 * it and only a replaced row object is drawn again (UIC-TABLE-2.11, UIC-TABLE-7.6).
 */
export function buildTableNodes<T extends TableRow>(
  rows: readonly T[],
  getChildRows: TableChildRows<T>,
  cache?: TableNodeCache<T>,
): readonly TableNode<T>[] {
  return mapTree<T, TableNode<T>>(
    rows,
    (row) => getChildRows?.(row),
    (row, children) => {
      const known = cache?.get(row);
      if (known && isSameList(known.children, children)) return known;
      const node = { id: row.id, row, children };
      cache?.set(row, node);
      return node;
    },
  );
}

/** A pinned row's node, kept from `cache` while its row object and its edge are the same. */
export function buildPinnedNode<T extends TableRow>(
  row: T,
  pin: TableRowPin,
  cache: TableNodeCache<T>,
): TableNode<T> {
  const known = cache.get(row);
  if (known?.pin === pin) return known;
  const node: TableNode<T> = { id: row.id, row, children: [], pin };
  cache.set(row, node);
  return node;
}

/**
 * The nodes whose row matches, or that hold a matching descendant, each keeping only its kept
 * children, so a match deep in the tree keeps the rows above it.
 */
export function filterTableNodes<T extends TableRow>(
  nodes: readonly TableNode<T>[],
  matches: (row: T) => boolean,
): readonly TableNode<T>[] {
  return mapTree(
    nodes,
    (node) => node.children,
    (node, children: TableNode<T>[]) =>
      matches(node.row) || children.length > 0 ? withChildren(node, children) : null,
  );
}

/** The nodes ordered by `compare` at every level; rows it cannot separate keep their order. */
export function sortTableNodes<T extends TableRow>(
  nodes: readonly TableNode<T>[],
  compare: (left: T, right: T) => number,
): readonly TableNode<T>[] {
  const ordered = (siblings: readonly TableNode<T>[]) =>
    [...siblings].sort((left, right) => compare(left.row, right.row));
  return mapTree(
    ordered(nodes),
    (node) => ordered(node.children),
    (node, children: TableNode<T>[]) => withChildren(node, children),
  );
}
