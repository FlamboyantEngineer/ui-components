import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TableColumn, TableProps } from './index.js';
import { resolveVirtualized } from './table-virtualization.js';
import { useTableRows } from './use-table-rows.js';

function resolvePage<T extends Item>(props: TableProps<T>) {
  const { result } = renderHook(() => useTableRows(props));
  return resolveVirtualized(props, result.current.nodes);
}

interface Item {
  id: string;
  name: string;
}

const rows = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({ id: `item-${index}`, name: `Item ${index}` }));
const name: TableColumn<Item> = { id: 'name', header: 'Name', isRowHeader: true };
const columns = [name];

describe('Table automatic virtualization (UIC-TABLE-7.3)', () => {
  it('UIC-TABLE-7.3 virtualizes a table that draws more than 100 rows', () => {
    expect(resolvePage({ rows: rows(100), columns })).toBe(false);
    expect(resolvePage({ rows: rows(101), columns })).toBe(true);
  });

  it('UIC-TABLE-7.3 counts the rows of one page', () => {
    expect(resolvePage({ rows: rows(500), columns, pagination: { pageSize: 50 } })).toBe(false);
    expect(resolvePage({ rows: rows(500), columns, pagination: { pageSize: 200 } })).toBe(true);
  });

  it('UIC-TABLE-7.3 keeps every row drawn when it pins a column or a row', () => {
    const pinned: TableColumn<Item>[] = [{ ...name, pin: 'start' }];
    expect(resolvePage({ rows: rows(200), columns: pinned })).toBe(false);
    expect(resolvePage({ rows: rows(200), columns, pinnedRows: { top: ['item-0'] } })).toBe(false);
    expect(resolvePage({ rows: rows(200), columns, pinnedRows: { top: [] } })).toBe(true);
  });

  it('UIC-TABLE-7.3 keeps every row drawn when cells wrap at a fixed row height', () => {
    const wrapping: TableColumn<Item>[] = [{ ...name, cellWrap: 'wrap' }];
    const fixed = { rows: rows(200), rowHeight: 40 };
    expect(resolvePage({ ...fixed, columns: wrapping })).toBe(false);
    expect(resolvePage({ ...fixed, columns, cellWrap: 'wrap' })).toBe(false);
    expect(resolvePage({ ...fixed, columns, cellWrap: 'nowrap' })).toBe(true);
    // Without a row height the rows are measured, so wrapped text keeps its height.
    expect(resolvePage({ rows: rows(200), columns: wrapping })).toBe(true);
    expect(resolvePage({ rows: rows(200), columns: wrapping, rowHeight: 'auto' })).toBe(true);
  });

  it('UIC-TABLE-7.3 follows virtualized when the owner sets it', () => {
    expect(resolvePage({ rows: rows(200), columns, virtualized: false })).toBe(false);
    expect(resolvePage({ rows: rows(3), columns, virtualized: true })).toBe(true);
  });
});

interface Nested extends Item {
  children?: Nested[];
}
const parents = (count: number, each: number): Nested[] =>
  rows(count).map((row) => ({
    ...row,
    children: rows(each).map((child) => ({ ...child, id: `${row.id}-${child.id}` })),
  }));
const nestedColumns: TableColumn<Nested>[] = [{ id: 'name', header: 'Name', isRowHeader: true }];
const getChildRows = (row: Nested) => row.children;
const resolve = (nested: Nested[], pagination?: { pageSize: number }) =>
  resolvePage({ rows: nested, columns: nestedColumns, getChildRows, pagination });

describe('Table automatic virtualization of nested rows (UIC-TABLE-7.3)', () => {
  it('UIC-TABLE-7.3 counts nested rows at any depth, open or not', () => {
    expect(resolve(parents(30, 20))).toBe(true);
    expect(resolve(parents(10, 9))).toBe(false);
  });

  it('UIC-TABLE-7.3 counts the nested rows of one page', () => {
    expect(resolve(parents(30, 20), { pageSize: 5 })).toBe(true);
    expect(resolve(parents(30, 9), { pageSize: 5 })).toBe(false);
  });
});

it('UIC-TABLE-7.3 counts the current page after local sorting and filtering', () => {
  const items = [{ id: 'first', name: 'Z' }, ...parents(1, 120)];
  const props: TableProps<Nested> = {
    rows: items,
    columns: nestedColumns,
    getChildRows,
    pagination: { pageSize: 1 },
  };
  expect(resolvePage(props)).toBe(false);
  expect(resolvePage({ ...props, pagination: { pageSize: 1, defaultPage: 2 } })).toBe(true);
  expect(
    resolvePage({ ...props, defaultSortDescriptor: { column: 'name', direction: 'ascending' } }),
  ).toBe(true);
  expect(resolvePage({ ...props, isFilterable: true, defaultFilter: { query: 'Item' } })).toBe(
    true,
  );
  expect(
    resolvePage({
      ...props,
      rows: parents(1, 120),
      isFilterable: true,
      defaultFilter: { query: 'Item 11' },
    }),
  ).toBe(false);
});
