import { within } from '@testing-library/dom';
import { htmlElementOf } from './dom-checks.js';
import type { NameMatch, TestUser } from './test-user.js';

const cellSelector =
  ':scope > :is(td, th, [role="cell"], [role="gridcell"], [role="rowheader"], [role="columnheader"])';

function cellsOf(row: Element): Element[] {
  return [...row.querySelectorAll(cellSelector)];
}

/** Presses the expand button of the tree row named `name`, expanding or collapsing it. */
export async function toggleTreeItem(user: TestUser, tree: Element, name: NameMatch) {
  const row = within(htmlElementOf(tree)).getByRole('row', { name });
  const button = row.querySelector('.ui-tree__expand');
  if (!button) throw new Error(`The tree row ${String(name)} has no children to expand.`);
  await user.click(button);
}

const tableSelector = 'table, [role="table"], [role="grid"], [role="treegrid"]';

/** A matching accessible name belonging to this grid, excluding any table rendered inside a cell. */
function tableName(table: Element, name: NameMatch) {
  if (!table.matches(tableSelector)) return name;
  return (text: string, element: Element | null) =>
    element?.closest(tableSelector) === table &&
    (typeof name === 'string' ? text === name : text.search(name) >= 0);
}

/**
 * The cell of a table or grid at the row named `rowName` (rows are named by their row header) and
 * the column whose header is named `columnName`.
 */
export function getTableCell(
  table: Element,
  rowName: NameMatch,
  columnName: NameMatch,
): HTMLElement {
  const queries = within(htmlElementOf(table));
  const header = queries.getByRole('columnheader', { name: tableName(table, columnName) });
  const headerRow = header.closest('tr, [role="row"]');
  const owner = { name: tableName(table, rowName) };
  const row =
    queries.queryByRole('rowheader', owner)?.closest('tr, [role="row"]') ??
    queries.getByRole('row', owner);
  const cells = cellsOf(row);
  const position = headerRow ? cellsOf(headerRow).indexOf(header) : -1;
  const column = header.getAttribute('aria-colindex') ?? String(position + 1);
  const positional = cells[position];
  const cell =
    cells.find((candidate) => candidate.getAttribute('aria-colindex') === column) ??
    (positional?.hasAttribute('aria-colindex') ? undefined : positional);
  if (!cell) throw new Error(`No cell in row ${String(rowName)} under ${String(columnName)}.`);
  return htmlElementOf(cell);
}
