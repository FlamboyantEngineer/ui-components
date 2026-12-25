'use client';

import { type CSSProperties, type ReactNode, useId } from 'react';
import { useTimeZone } from '../../core/clock.js';
import { measuredProperty } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  historyStrings,
  tableStrings,
} from '../../core/strings/index.js';
import {
  Cell,
  type CellRenderProps,
  Collection,
  Row,
  useLocale,
  useNumberFormatter,
} from '../../primitives/index.js';
import { getDateFormatter } from '../../utils/intl-format.js';
import { isDate } from '../../utils/is-date.js';
import { readOwn } from '../../utils/read-own.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { TableExpandButton } from './table-data-cell.js';
import {
  aggregateCellValues,
  formatGroupValue,
  isGroupNode,
  type TableBodyNode,
  type TableGroup,
  type TableGroupNode,
} from './table-groups.js';
import { tableHooks as hooks } from './table-hooks.js';
import { TableDataRow } from './table-row.js';
import type { TableRowModel } from './table-row-model.js';
import { getCellValue, type TableColumn, type TableRow } from './table-rows.js';
import { renderCellElement, renderLabelledRow } from './table-spanning-row.js';
import { getColumnCellProps, TableEdgeCell } from './table-structural-cell.js';
import { getColumnPin, getPinStyle } from './table-structure.js';

/** A column's cell in a group header row: its aggregate of the group's rows, if it has one. */
function renderAggregate<T extends TableRow>(
  column: TableColumn<T>,
  rows: readonly T[],
  format: Intl.NumberFormat,
): ReactNode {
  const { aggregate } = column;
  if (aggregate === undefined) return null;
  if (typeof aggregate === 'function') return aggregate(rows);
  const value = aggregateCellValues(
    rows.map((row) => getCellValue(row, column)),
    aggregate,
  );
  return value === null ? null : format.format(value);
}

/**
 * The group's heading as text: the grouping's name and the group's value, a date as its day in the
 * provider's time zone and a number in the provider's number format.
 */
function useGroupHeading<T>(group: TableGroup<T>, format: Intl.NumberFormat): string {
  const strings = useText(commonStrings, contentStrings, historyStrings, tableStrings);
  const days = getDateFormatter(useLocale().locale, {
    dateStyle: 'medium',
    timeZone: useTimeZone(),
  });
  const { value } = group;
  const text = formatGroupValue(value);
  if (text === '') return strings.groupHeading(group.label, strings.emptyValue);
  if (isDate(value)) return strings.groupHeading(group.label, days.format(value));
  if (typeof value === 'number') return strings.groupHeading(group.label, format.format(value));
  return strings.groupHeading(group.label, text);
}

/** The group cell's content: the expand button, the label and the number of rows. */
function GroupLabel<T>(props: {
  /** The prefix of the label's and the count's ids, which name the row. */
  labelId: string;
  values: CellRenderProps;
  group: TableGroup<T>;
  label: ReactNode;
  format: Intl.NumberFormat;
}) {
  const strings = useText(commonStrings, contentStrings, historyStrings, tableStrings);
  const count = props.group.rows.length;
  return (
    <>
      <TableExpandButton {...props.values} />
      <span id={`${props.labelId}-label`} className={hooks.slotClass('group-label')}>
        {props.label}
      </span>
      {/* The count reads as words; the drawn number is for the eye. */}
      <span className={hooks.slotClass('group-count')} aria-hidden="true">
        {props.format.format(count)}
      </span>{' '}
      <VisuallyHidden as="span" id={`${props.labelId}-count`}>
        {strings.itemCount(count)}
      </VisuallyHidden>
    </>
  );
}

/**
 * A group header row: the expand button, label and count under the first data column, the other
 * columns' aggregates, then its rows.
 */
function TableGroupRow<T extends TableRow>({
  id,
  node,
  model,
}: {
  id: string;
  node: TableGroupNode<T>;
  model: TableRowModel<T>;
}) {
  const strings = useText(commonStrings, contentStrings, historyStrings, tableStrings);
  const format = useNumberFormatter();
  const { group } = node;
  const { structure, pinOffsets } = model;
  const heading = useGroupHeading(group, format);
  const firstColumn = structure.columns[0];
  const labelPin = firstColumn ? getColumnPin(structure, firstColumn) : undefined;
  const labelStyle = ({ level }: CellRenderProps): CSSProperties => ({
    ...getPinStyle(labelPin, firstColumn ? readOwn(pinOffsets, firstColumn.id) : undefined),
    ...measuredProperty('table-level', String(level)),
  });
  const labelId = useId();
  const textValue = strings.labelWithCount(heading, strings.itemCount(group.rows.length));
  // The expand button is named after its cell, whose own name leaves the button's words out.
  const cellName = model.renderGroupLabel ? undefined : { 'aria-label': textValue };
  return (
    <Row
      id={id}
      textValue={textValue}
      // Focusable to expand and collapse, never selectable.
      isDisabled
      disabledBehavior="selection"
      className={hooks.slotClass('group-row')}
      // Named by its label and count, whichever columns are row headers.
      render={renderLabelledRow(structure.isVirtualized, `${labelId}-label ${labelId}-count`)}
    >
      {structure.hasSelection ? (
        <TableEdgeCell kind="selection" slot="aggregate-cell" {...{ structure, pinOffsets }} />
      ) : null}
      {/* One cell per column, as React Aria counts a parent row's cells to number its rows. */}
      <Cell
        style={labelStyle}
        render={renderCellElement(structure.isVirtualized, cellName)}
        {...hooks.slot('group-cell', { column: firstColumn?.id, pinned: labelPin })}
      >
        {(values) => (
          <GroupLabel
            labelId={labelId}
            values={values}
            group={group}
            label={model.renderGroupLabel?.(group) ?? heading}
            format={format}
          />
        )}
      </Cell>
      {structure.columns.slice(1).map((column) => (
        <Cell
          key={column.id}
          {...getColumnCellProps('aggregate-cell', { structure, column, pinOffsets })}
        >
          {renderAggregate(column, group.rows, format)}
        </Cell>
      ))}
      {structure.hasActions ? (
        <TableEdgeCell kind="actions" slot="aggregate-cell" {...{ structure, pinOffsets }} />
      ) : null}
      <Collection items={node.children} dependencies={[model]}>
        {(child) => renderBodyNode(child, model)}
      </Collection>
    </Row>
  );
}

/** A node of the table body: a group header row with its contents, or a row with its own. */
export function renderBodyNode<T extends TableRow>(
  node: TableBodyNode<T>,
  model: TableRowModel<T>,
): ReactNode {
  return isGroupNode(node) ? (
    <TableGroupRow id={toCollectionKey(node.id)} node={node} model={model} />
  ) : (
    <TableDataRow id={toCollectionKey(node.id)} node={node} model={model} />
  );
}
