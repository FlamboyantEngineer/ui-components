import type { Key } from '../../core/props.js';

/** A relation between a row item and a column item of a relation matrix. */
export interface RelationMatrixRelation {
  row: Key;
  column: Key;
  /** The relation's kind, one of the matrix's `kinds`. */
  kind?: string | undefined;
}

/** The relations of one row by column. */
export type RelationMatrixRowRelations = ReadonlyMap<Key, RelationMatrixRelation>;

/** The rows' relations of the last index, which the next one keeps where they are the same. */
export type RelationMatrixRowCache = Map<Key, RelationMatrixRowRelations>;

/** The relations of a matrix by cell, and how many each row and column holds. */
export interface RelationMatrixIndex {
  get: (row: Key, column: Key) => RelationMatrixRelation | undefined;
  /** A row's relations by column, the same map as the last index's while they are the same (with a cache). */
  row: (row: Key) => RelationMatrixRowRelations | undefined;
  countRow: (row: Key) => number;
  countColumn: (column: Key) => number;
}

/** Whether two rows hold the same relation objects in the same cells. */
function isSameRow(a: RelationMatrixRowRelations, b: RelationMatrixRowRelations | undefined) {
  if (b?.size !== a.size) return false;
  for (const [column, relation] of a) if (b.get(column) !== relation) return false;
  return true;
}

/**
 * Indexes `relations` by cell, keeping the first relation of a cell and leaving out those whose row
 * or column is not on the matrix, and counts the cells related in each row and column. A row whose
 * relations are the same as in `cache` keeps its map, so its row need not draw again; `cache` then
 * holds this index's rows.
 */
export function indexRelations(
  relations: readonly RelationMatrixRelation[],
  axes: { rows: readonly { id: Key }[]; columns: readonly { id: Key }[] },
  cache?: RelationMatrixRowCache,
): RelationMatrixIndex {
  const rowKeys = new Set(axes.rows.map((row) => row.id));
  const columnKeys = new Set(axes.columns.map((column) => column.id));
  const cells = new Map<Key, Map<Key, RelationMatrixRelation>>();
  const columnCounts = new Map<Key, number>();
  for (const relation of relations) {
    if (!rowKeys.has(relation.row) || !columnKeys.has(relation.column)) continue;
    const row = cells.get(relation.row) ?? new Map<Key, RelationMatrixRelation>();
    if (row.has(relation.column)) continue;
    row.set(relation.column, relation);
    cells.set(relation.row, row);
    columnCounts.set(relation.column, (columnCounts.get(relation.column) ?? 0) + 1);
  }
  const kept = new Map<Key, RelationMatrixRowRelations>();
  for (const [row, map] of cells) {
    const last = cache?.get(row);
    kept.set(row, last && isSameRow(map, last) ? last : map);
  }
  if (cache) {
    cache.clear();
    for (const [row, map] of kept) cache.set(row, map);
  }
  return {
    get: (row, column) => kept.get(row)?.get(column),
    row: (row) => kept.get(row),
    countRow: (row) => kept.get(row)?.size ?? 0,
    countColumn: (column) => columnCounts.get(column) ?? 0,
  };
}

/**
 * `relations` with the relation of one cell added (with `kind`) or removed: an owner's way to
 * apply a cell action that toggles a relation.
 */
export function toggleRelation(
  relations: readonly RelationMatrixRelation[],
  cell: { row: Key; column: Key; kind?: string | undefined },
): RelationMatrixRelation[] {
  const isCell = (relation: RelationMatrixRelation) =>
    relation.row === cell.row && relation.column === cell.column;
  if (relations.some(isCell)) return relations.filter((relation) => !isCell(relation));
  const added: RelationMatrixRelation = { row: cell.row, column: cell.column };
  if (cell.kind !== undefined) added.kind = cell.kind;
  return [...relations, added];
}

/**
 * `relations` with the relation of one cell replaced by `cell.relation`, or removed when it is
 * `null`: an owner's way to apply a change from the cell menu.
 */
export function setRelation(
  relations: readonly RelationMatrixRelation[],
  cell: { row: Key; column: Key; relation: RelationMatrixRelation | null },
): RelationMatrixRelation[] {
  const others = relations.filter(
    (relation) => relation.row !== cell.row || relation.column !== cell.column,
  );
  return cell.relation ? [...others, cell.relation] : others;
}
