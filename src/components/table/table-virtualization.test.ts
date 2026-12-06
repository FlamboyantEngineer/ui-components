import { describe, expect, it } from 'vitest';
import type { TableColumn } from './index.js';
import { resolveVirtualized } from './table-virtualization.js';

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
    expect(resolveVirtualized({ rows: rows(100), columns })).toBe(false);
    expect(resolveVirtualized({ rows: rows(101), columns })).toBe(true);
  });

  it('UIC-TABLE-7.3 counts the rows of one page', () => {
    expect(resolveVirtualized({ rows: rows(500), columns, pagination: { pageSize: 50 } })).toBe(
      false,
    );
    expect(resolveVirtualized({ rows: rows(500), columns, pagination: { pageSize: 200 } })).toBe(
      true,
    );
  });

  it('UIC-TABLE-7.3 keeps every row drawn when it pins a column or a row', () => {
    const pinned: TableColumn<Item>[] = [{ ...name, pin: 'start' }];
    expect(resolveVirtualized({ rows: rows(200), columns: pinned })).toBe(false);
    expect(resolveVirtualized({ rows: rows(200), columns, pinnedRows: { top: ['item-0'] } })).toBe(
      false,
    );
    expect(resolveVirtualized({ rows: rows(200), columns, pinnedRows: { top: [] } })).toBe(true);
  });

  it('UIC-TABLE-7.3 keeps every row drawn when cells wrap at a fixed row height', () => {
    const wrapping: TableColumn<Item>[] = [{ ...name, cellWrap: 'wrap' }];
    expect(resolveVirtualized({ rows: rows(200), columns: wrapping })).toBe(false);
    expect(resolveVirtualized({ rows: rows(200), columns, cellWrap: 'wrap' })).toBe(false);
    expect(resolveVirtualized({ rows: rows(200), columns, cellWrap: 'nowrap' })).toBe(true);
    expect(resolveVirtualized({ rows: rows(200), columns: wrapping, rowHeight: 'auto' })).toBe(
      true,
    );
  });

  it('UIC-TABLE-7.3 follows virtualized when the owner sets it', () => {
    expect(resolveVirtualized({ rows: rows(200), columns, virtualized: false })).toBe(false);
    expect(resolveVirtualized({ rows: rows(3), columns, virtualized: true })).toBe(true);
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
  resolveVirtualized({ rows: nested, columns: nestedColumns, getChildRows, pagination });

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
