'use client';

import { type CSSProperties, memo, useCallback, useMemo } from 'react';
import type { GlyphComponent } from '../../core/glyph-types.js';
import { CheckGlyph } from '../../core/glyphs.js';
import type { Tone } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { relationStrings } from '../../core/strings/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useLatest } from '../../utils/use-latest.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type { MatrixPosition } from './matrix-navigation.js';
import type { MatrixColumnTracks } from './matrix-window.js';
import type { RelationMatrixItem, RelationMatrixKind } from './relation-matrix.js';
import { RelationCount } from './relation-matrix-header.js';
import { relationMatrixHooks as hooks } from './relation-matrix-hooks.js';
import type {
  RelationMatrixRelation,
  RelationMatrixRowRelations,
} from './relation-matrix-model.js';

/**
 * What every row of a matrix shares. It keeps its identity while focus moves, while a scroll keeps
 * the same columns and while relations change, so only the rows whose own props change are drawn
 * again.
 */
export interface RelationMatrixRowContext {
  columns: readonly RelationMatrixItem[];
  /** The rendered column indices. */
  indices: readonly number[];
  tracks: MatrixColumnTracks;
  kinds: ReadonlyMap<string, RelationMatrixKind>;
  /** Whether a press on a body cell is an action. */
  isActionable: boolean;
  onCellPress: (position: MatrixPosition) => void;
  virtualized: boolean;
  rowHeight: number;
}

/**
 * The context every row shares. It keeps its identity while focus moves and while a scroll keeps
 * the same columns; a press goes to the latest `onCellPress`.
 */
export function useRowContext(
  { columns: indices, tracks }: { columns: readonly number[]; tracks: MatrixColumnTracks },
  options: Omit<RelationMatrixRowContext, 'indices' | 'tracks'>,
): RelationMatrixRowContext {
  const { columns, kinds, isActionable, virtualized, rowHeight } = options;
  const latestPress = useLatest(options.onCellPress);
  const onCellPress = useCallback(
    (position: MatrixPosition) => latestPress.current(position),
    [latestPress],
  );
  return useMemo(
    () => ({
      columns,
      indices,
      tracks,
      kinds,
      isActionable,
      onCellPress,
      virtualized,
      rowHeight,
    }),
    [columns, indices, tracks, kinds, isActionable, onCellPress, virtualized, rowHeight],
  );
}

interface RelationMatrixRowProps {
  row: RelationMatrixItem;
  rowIndex: number;
  /** The row's relations by column, the same map while they are the same. */
  relations: RelationMatrixRowRelations | undefined;
  /** The focused column of this row (`-1` for its header), or null when focus is in another row. */
  focusedColumn: number | null;
  /** Whether focus is within the grid on this row. */
  isCurrent: boolean;
  context: RelationMatrixRowContext;
}

interface CellProps {
  relation: RelationMatrixRelation | undefined;
  /** How a mark without a kind label reads: the provider's `related` text, looked up per row. */
  relatedLabel: string;
  row: number;
  column: number;
  isFocused: boolean;
  gridColumn: number | undefined;
  context: RelationMatrixRowContext;
}

/** A related cell's mark: its kind's glyph (`check` by default), read as its kind's label (or the provider's `related` text). */
function RelationMark({ label, glyph }: { label: string; glyph: GlyphComponent | undefined }) {
  return (
    <span {...hooks.slot('mark')}>
      <Glyph icon={glyph ?? CheckGlyph} />
      <VisuallyHidden as="span">{label}</VisuallyHidden>
    </span>
  );
}

const RelationMatrixCell = /* @__PURE__ */ memo(function RelationMatrixCell({
  relation,
  relatedLabel,
  row,
  column,
  isFocused,
  gridColumn,
  context,
}: CellProps) {
  const kind = relation?.kind === undefined ? undefined : context.kinds.get(relation.kind);
  const tone: Tone | undefined = relation ? (kind?.tone ?? 'neutral') : undefined;
  return (
    <div
      role="gridcell"
      aria-colindex={column + 2}
      tabIndex={isFocused ? 0 : -1}
      {...hooks.slot('cell', { related: Boolean(relation), kind: relation?.kind, tone })}
      style={{ gridColumn }}
      onClick={context.isActionable ? () => context.onCellPress({ row, column }) : undefined}
    >
      {relation ? <RelationMark label={kind?.label ?? relatedLabel} glyph={kind?.glyph} /> : null}
    </div>
  );
});

function rowStyle(context: RelationMatrixRowContext, rowIndex: number): CSSProperties {
  const style: CSSProperties = {
    width: 'max-content',
    gridTemplateColumns: context.tracks.template,
  };
  if (!context.virtualized) return style;
  return {
    ...style,
    position: 'absolute',
    top: rowIndex * context.rowHeight,
    insetInlineStart: 0,
    height: context.rowHeight,
  };
}

/**
 * One row of the matrix: its row header (label and relation count), pinned to the start, then a
 * cell per rendered column, marked when its row and column items are related. It draws again only
 * when its own props change, such as focus entering or leaving it.
 */
export const RelationMatrixRow = /* @__PURE__ */ memo(function RelationMatrixRow({
  row,
  rowIndex,
  relations,
  focusedColumn,
  isCurrent,
  context,
}: RelationMatrixRowProps) {
  const { columns, indices, tracks } = context;
  const strings = useText(relationStrings);
  const count = relations?.size ?? 0;
  return (
    <div
      role="row"
      aria-rowindex={rowIndex + 2}
      {...hooks.slot('row', { uncovered: count === 0 })}
      style={rowStyle(context, rowIndex)}
    >
      <div
        role="rowheader"
        aria-colindex={1}
        tabIndex={focusedColumn === -1 ? 0 : -1}
        {...hooks.slot('row-header', { uncovered: count === 0, current: isCurrent })}
        style={{ position: 'sticky', insetInlineStart: 0, zIndex: 1, gridColumn: 1 }}
      >
        <span {...hooks.slot('row-label')}>{row.label}</span>{' '}
        <RelationCount count={count} slot="row-count" />
      </div>
      {indices.map((columnIndex) => {
        const column = requireDefined(columns[columnIndex]);
        return (
          <RelationMatrixCell
            key={toKeyIdentity(column.id)}
            relation={relations?.get(column.id)}
            relatedLabel={strings.related}
            row={rowIndex}
            column={columnIndex}
            isFocused={focusedColumn === columnIndex}
            gridColumn={tracks.lines.get(columnIndex)}
            context={context}
          />
        );
      })}
    </div>
  );
});
