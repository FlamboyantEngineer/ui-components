'use client';

import {
  isValidElement,
  type JSX,
  type ReactNode,
  type SyntheticEvent,
  useId,
  useLayoutEffect,
  useState,
} from 'react';
import {
  type GlyphComponent,
  SortAscendingGlyph,
  SortDescendingGlyph,
  SortNoneGlyph,
} from '../../core/glyphs.js';
import type { SortDirection } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Column, ColumnResizer } from '../../primitives/index.js';
import { FreeControls } from '../../utils/free-controls.js';
import { isInteractiveTarget } from '../../utils/is-interactive-target.js';
import { keepTextControlKeys } from '../../utils/text-control-keys.js';
import { toColumnKey } from '../../utils/to-collection-key.js';
import { Icon } from '../icon/icon.js';
import { getColumnBounds, type TableColumnWidths } from './column-sizing.js';
import { TableColumnResizer } from './table-column-resizer.js';
import { getColumnText } from './table-columns.js';
import { tableHooks as hooks } from './table-hooks.js';
import type { TableColumn, TableColumnPin } from './table-rows.js';
import { getPinStyle } from './table-structure.js';
import { useColumnDrag } from './use-column-drag.js';
import type { TableColumnDrag } from './use-column-reorder.js';

/** What a data column header shows beyond the column's own declaration. */
export interface TableColumnHeaderState {
  width: TableColumnWidths[string];
  sizing: 'content' | 'flex' | 'fixed';
  isVirtualized: boolean;
  isRowHeader: boolean;
  pin: TableColumnPin | undefined;
  /** The pinned header's distance from its edge, in pixels. */
  pinOffset: number | undefined;
  /** Previews and keeps a static table's resize; a virtualized table's goes through React Aria. */
  onResize: (width: number) => void;
  onResizeEnd: (width: number) => void;
  onResizeCancel: () => void;
  /** Who keeps the widths; a resize begun for another owner is cancelled. */
  widthsOwner: object;
  sortDirection: SortDirection | undefined;
  /** The column's place in a sort by several columns, from 1. */
  sortPriority: number | undefined;
  /** The table's shared column drag, or null while no column reorders. */
  drag: TableColumnDrag | null;
  isFiltered: boolean;
  /** The filter button, for a filterable column. */
  filter: ReactNode;
  /** Measure the pinned columns and rows from inside the header; the first data column holds them. */
  probes: ReactNode;
}

const sortGlyphs: Readonly<Record<SortDirection | 'none', GlyphComponent>> = {
  ascending: SortAscendingGlyph,
  descending: SortDescendingGlyph,
  none: SortNoneGlyph,
};

/** A nested control starts no press on the sortable header around it. */
function stopControlPress(event: SyntheticEvent<HTMLElement>) {
  if (isInteractiveTarget(event.target, event.currentTarget)) event.stopPropagation();
}

function TableColumnLabel({ children }: { children: ReactNode }) {
  return (
    <span
      onPointerDown={stopControlPress}
      onMouseDown={stopControlPress}
      onTouchStart={stopControlPress}
      onClick={stopControlPress}
    >
      <FreeControls>{children}</FreeControls>
    </span>
  );
}

/** Leaves a nested field's caret and input keys to the field before grid capture runs. */
function renderColumnElement(isVirtualized: boolean) {
  return (props: JSX.IntrinsicElements['th' | 'div']) => {
    const keyed = keepTextControlKeys(props);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria hands cell props for the th this branch renders
    return isVirtualized ? <div {...keyed} /> : <th {...(keyed as JSX.IntrinsicElements['th'])} />;
  };
}

/**
 * A resizable column's resizer: the table's own over a static table's CSS grid tracks, React
 * Aria's over a virtualized table's measured layout.
 */
function ColumnResize<T>({
  column,
  state,
  columnLabelId,
}: {
  column: TableColumn<T>;
  state: TableColumnHeaderState;
  columnLabelId: string;
}) {
  const strings = useText(commonStrings);
  if (state.isVirtualized) {
    return <ColumnResizer className={hooks.slotClass('resizer')} aria-label={strings.resize} />;
  }
  return (
    <TableColumnResizer
      label={strings.resize}
      columnLabelId={columnLabelId}
      width={typeof state.width === 'number' ? state.width : null}
      {...getColumnBounds(column)}
      onResize={state.onResize}
      onResizeEnd={state.onResizeEnd}
      onResizeCancel={state.onResizeCancel}
      owner={state.widthsOwner}
    />
  );
}

interface DataColumnProps<T> {
  column: TableColumn<T>;
  state: TableColumnHeaderState;
}

type ColumnDragState = ReturnType<typeof useColumnDrag>;

interface ColumnContentProps<T> extends DataColumnProps<T> {
  labelId: string;
}

/** What dragging the columns of a table adds to a header's content; without it there is none. */
interface ColumnDragParts {
  contentRef?: ColumnDragState['ref'];
  contentProps?: ColumnDragState['targetProps'];
  labelProps?: ColumnDragState['sourceProps'] | undefined;
}

/** A header's label, sort glyph and filter button. */
function ColumnContent<T>({
  column,
  state,
  labelId,
  contentRef,
  contentProps,
  labelProps,
}: ColumnContentProps<T> & ColumnDragParts) {
  return (
    <div ref={contentRef} {...contentProps} {...hooks.slot('column-content')}>
      <span id={labelId} {...labelProps} {...hooks.slot('column-label')}>
        <TableColumnLabel>{column.header}</TableColumnLabel>
      </span>
      {column.allowsSorting ? (
        <Icon
          icon={sortGlyphs[state.sortDirection ?? 'none']}
          size="sm"
          className={hooks.slotClass('sort-icon')}
        />
      ) : null}
      {state.filter}
    </div>
  );
}

/** Where a header stands in a column drag: what is over it, and whether it is the one dragged. */
interface ColumnDragMarks {
  setDropPosition: (position: ColumnDragState['dropPosition']) => void;
  setDragging: (isDragging: boolean) => void;
}

/**
 * The content of a header in a table whose columns reorder: it takes the others and may drag its
 * own. React Aria's drag draws the component that calls it again whenever the reader changes
 * between pointer and keyboard. The header around this one is part of the table's collection, so
 * drawing that would draw every row; it hears only of a drag (UIC-TABLE-7.6).
 */
function DraggableColumnContent<T>({
  drag,
  marks: { setDropPosition, setDragging },
  ...props
}: ColumnContentProps<T> & { drag: TableColumnDrag; marks: ColumnDragMarks }) {
  const { column } = props;
  const isReorderable = column.allowsReordering === true;
  const { ref, targetProps, sourceProps, dropPosition, isDragging } = useColumnDrag({
    id: column.id,
    textValue: getColumnText(column),
    allowsReordering: isReorderable,
    drag,
  });
  useLayoutEffect(() => setDropPosition(dropPosition), [setDropPosition, dropPosition]);
  useLayoutEffect(() => setDragging(isDragging), [setDragging, isDragging]);
  return (
    <ColumnContent
      {...props}
      contentRef={ref}
      contentProps={targetProps}
      labelProps={isReorderable ? sourceProps : undefined}
    />
  );
}

/**
 * One data column header: its content (the label, which drags a reorderable column, the sort glyph
 * and the filter button), which takes another column dropped on it, and the resizer, with its pin,
 * sort, filter and drop states.
 */
export function DataColumn<T>({ column, state }: DataColumnProps<T>) {
  const labelId = useId();
  const [dropPosition, setDropPosition] = useState<ColumnDragState['dropPosition']>(null);
  const [isDragging, setDragging] = useState(false);
  const { drag } = state;
  const hasControls =
    column.allowsResizing === true || state.filter !== null || isValidElement(column.header);
  return (
    <Column
      id={toColumnKey(column.id)}
      textValue={getColumnText(column)}
      isRowHeader={state.isRowHeader}
      allowsSorting={column.allowsSorting}
      render={renderColumnElement(state.isVirtualized)}
      width={state.width}
      {...getColumnBounds(column)}
      // Focusable children: focus the header itself so Enter still sorts.
      focusMode={hasControls ? 'cell' : undefined}
      style={getPinStyle(state.pin, state.pinOffset)}
      {...hooks.slot('column', {
        kind: 'data',
        align: column.align ?? 'start',
        column: column.id,
        sizing: state.sizing,
        pinned: state.pin,
        sortPriority: state.sortPriority,
        filtered: state.isFiltered,
        dropPosition: (drag && dropPosition) ?? undefined,
        dragging: drag !== null && isDragging,
        allowsReordering: column.allowsReordering,
      })}
    >
      {drag ? (
        <DraggableColumnContent
          {...{ column, state, labelId, drag }}
          marks={{ setDropPosition, setDragging }}
        />
      ) : (
        <ColumnContent {...{ column, state, labelId }} />
      )}
      {column.allowsResizing ? (
        <ColumnResize column={column} state={state} columnLabelId={labelId} />
      ) : null}
      {state.probes}
    </Column>
  );
}
