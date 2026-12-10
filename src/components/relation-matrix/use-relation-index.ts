'use client';

import { useMemo, useState } from 'react';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { MatrixPosition } from './matrix-navigation.js';
import type { RelationMatrixProps } from './relation-matrix.js';
import { indexRelations, type RelationMatrixRowCache } from './relation-matrix-model.js';

/**
 * The matrix's relations by row and column, its kinds by id, the row and column keys, and the
 * press on a body cell, which reports the cell and its relation to `onCellAction`.
 */
export function useRelationIndex(
  {
    rows,
    columns,
    relations,
    kinds,
  }: Pick<RelationMatrixProps, 'rows' | 'columns' | 'relations' | 'kinds'>,
  onCellAction: RelationMatrixProps['onCellAction'],
) {
  // The last index's rows, so a row whose relations did not change keeps its relations map.
  const [cache] = useState<RelationMatrixRowCache>(() => new Map());
  const index = useMemo(
    () => indexRelations(relations, { rows, columns }, cache),
    [cache, relations, rows, columns],
  );
  const kindMap = useMemo(() => new Map(kinds?.map((kind) => [kind.id, kind])), [kinds]);
  const rowIds = useMemo(() => rows.map((row) => toKeyIdentity(row.id)), [rows]);
  const columnIds = useMemo(() => columns.map((column) => toKeyIdentity(column.id)), [columns]);
  const onCellPress = ({ row, column }: MatrixPosition) => {
    const rowItem = rows[row];
    const columnItem = columns[column];
    if (!onCellAction || !rowItem || !columnItem) return;
    const relation = index.get(rowItem.id, columnItem.id) ?? null;
    onCellAction({ row: rowItem.id, column: columnItem.id, relation });
  };
  return { index, kindMap, rowIds, columnIds, onCellPress };
}
