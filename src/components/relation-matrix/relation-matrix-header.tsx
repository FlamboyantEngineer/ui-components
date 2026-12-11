'use client';

import type { RefObject } from 'react';
import { useText } from '../../core/provider.js';
import { relationStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { formatCount } from '../../utils/count.js';
import { requireDefined } from '../../utils/require-defined.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { TruncationTooltip } from '../tooltip/tooltip.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type { MatrixPosition } from './matrix-navigation.js';
import type { MatrixColumnTracks } from './matrix-window.js';
import type { RelationMatrixItem } from './relation-matrix.js';
import { relationMatrixHooks as hooks } from './relation-matrix-hooks.js';
import type { RelationMatrixIndex } from './relation-matrix-model.js';

interface RelationMatrixHeaderProps {
  headerRef: RefObject<HTMLDivElement | null>;
  cornerRef: RefObject<HTMLDivElement | null>;
  columns: readonly RelationMatrixItem[];
  /** The rendered column indices. */
  indices: readonly number[];
  tracks: MatrixColumnTracks;
  index: RelationMatrixIndex;
  /** Names the row headers' column; defaults to the `relationItems` string. */
  rowsLabel: string | undefined;
  focus: MatrixPosition;
  /** Whether focus is in the grid, which marks the focused cell's column header current. */
  isFocusWithin: boolean;
}

/** A count shown as digits in the provider locale and read as the provider's `relationCount` text. */
export function RelationCount({
  count,
  slot,
}: {
  count: number;
  slot: 'row-count' | 'column-count';
}) {
  const strings = useText(relationStrings);
  const { locale } = useLocale();
  return (
    <span {...hooks.slot(slot)}>
      <span aria-hidden="true">{formatCount(count, locale)}</span>
      <VisuallyHidden as="span">{strings.relationCount(count)}</VisuallyHidden>
    </span>
  );
}

/**
 * The header row, pinned to the top of the matrix: the corner header naming the row headers,
 * pinned to its start, then one column header per rendered column with its label (cut or rotated
 * by the stylesheet, shown whole in a tooltip when cut) and its relation count.
 */
export function RelationMatrixHeader({
  headerRef,
  cornerRef,
  columns,
  indices,
  tracks,
  index,
  rowsLabel,
  focus,
  isFocusWithin,
}: RelationMatrixHeaderProps) {
  const strings = useText(relationStrings);
  return (
    <div
      ref={headerRef}
      role="row"
      aria-rowindex={1}
      {...hooks.slot('header')}
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 2,
        width: 'max-content',
        gridTemplateColumns: tracks.template,
      }}
    >
      <div
        ref={cornerRef}
        role="columnheader"
        aria-colindex={1}
        tabIndex={focus.row === -1 && focus.column === -1 ? 0 : -1}
        {...hooks.slot('corner')}
        style={{ position: 'sticky', insetInlineStart: 0, zIndex: 1, gridColumn: 1 }}
      >
        {rowsLabel ?? strings.relationItems}
      </div>
      {indices.map((columnIndex) => {
        const column = requireDefined(columns[columnIndex]);
        const count = index.countColumn(column.id);
        const isFocused = focus.row === -1 && focus.column === columnIndex;
        const isCurrent = isFocusWithin && focus.column === columnIndex;
        return (
          <div
            key={toKeyIdentity(column.id)}
            role="columnheader"
            aria-colindex={columnIndex + 2}
            tabIndex={isFocused ? 0 : -1}
            {...hooks.slot('column', { uncovered: count === 0, current: isCurrent })}
            style={{ gridColumn: tracks.lines.get(columnIndex) }}
          >
            <TruncationTooltip className={hooks.slotClass('column-label')}>
              {column.label}
            </TruncationTooltip>{' '}
            <RelationCount count={count} slot="column-count" />
          </div>
        );
      })}
    </div>
  );
}
