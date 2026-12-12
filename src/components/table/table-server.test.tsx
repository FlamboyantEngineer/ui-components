// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { Table, type TableProps } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Line {
  children?: Line[];
  id: string;
  name: string;
  city: string;
  note: string;
}

const columns: TableColumn<Line>[] = [
  { id: 'name', header: 'Name' },
  { id: 'city', header: 'City' },
  { id: 'note', header: 'Note' },
];

function lines(count: number): Line[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `line-${String(index)}`,
    name: `Name ${String(index)}`,
    city: `City ${String(index % 40)}`,
    note: `Note ${String(index)}`,
  }));
}

function renderTable(input: number | Omit<TableProps<Line>, 'columns'>) {
  const started = performance.now();
  const props =
    typeof input === 'number' ? { rows: lines(input) } : { serverRowCount: 3, ...input };
  return {
    html: renderToString(
      <UiProvider>
        <Table aria-label="Lines" columns={columns} {...props} />
      </UiProvider>,
    ),
    elapsed: performance.now() - started,
  };
}

describe('Table on the server', () => {
  it('UIC-TABLE-7.3 server-renders the first rows of a table that virtualizes, quickly', () => {
    renderTable(100);
    // React Aria commits a table's server collection once per row, each commit walking every row
    // so far: 2,000 rows took seconds when every row was handed to it.
    const { html, elapsed } = renderTable(2000);
    expect(elapsed).toBeLessThan(1000);
    expect(html).not.toContain('data-virtualized');
    expect(html).toContain('Name 0<');
    expect(html).toContain('Name 19<');
    expect(html).not.toContain('Name 20<');
  });

  it('UIC-TABLE-7.3 server-renders as many rows as serverRowCount asks', () => {
    // eslint-disable-next-line testing-library/render-result-naming-convention -- renderToString returns an HTML string, not a render result
    const html = renderToString(
      <Table aria-label="Lines" rows={lines(500)} columns={columns} serverRowCount={5} />,
    );
    expect(html).toContain('Name 4<');
    expect(html).not.toContain('Name 5<');
  });

  it('UIC-TABLE-7.3 server-renders a table of 100 rows with every row', () => {
    const { html } = renderTable(100);
    expect(html).not.toContain('data-virtualized');
    expect(html).toContain('Name 99<');
  });
});

const getChildren = (row: Line) => row.children;

it('UIC-TABLE-7.3 trims descendants of a final branch on the server', () => {
  const branch = { id: 'branch', name: 'Branch', city: '', note: '', children: lines(120) };
  const root = { id: 'root', name: 'Root', city: '', note: '', children: [branch] };
  const { html } = renderTable({
    rows: [root],
    getChildRows: getChildren,
    defaultExpandedKeys: ['root', 'branch'],
  });
  expect(html).toContain('Root<');
  expect(html).toContain('Branch<');
  expect(html).toContain('Name 0<');
  expect(html).not.toContain('Name 1<');
});

it('UIC-TABLE-7.3 counts both group headers against the server limit', () => {
  const rows = lines(120).map((row) => ({ ...row, city: 'North', note: 'Open' }));
  const { html } = renderTable({ rows, groupBy: ['city', 'note'] });
  expect(html).toContain('City: North');
  expect(html).toContain('Note: Open');
  expect(html).toContain('Name 0<');
  expect(html).not.toContain('Name 1<');
});

it('UIC-TABLE-7.3 virtualizes a large second page after a small first page', () => {
  const rows = [
    { id: 'first', name: 'First', city: '', note: '' },
    { id: 'branch', name: 'Branch', city: '', note: '', children: lines(120) },
  ];
  const { html } = renderTable({
    rows,
    pagination: { page: 2, pageSize: 1 },
    getChildRows: getChildren,
    defaultExpandedKeys: ['branch'],
  });
  expect(html).toContain('Branch<');
  expect(html).toContain('Name 1<');
  expect(html).not.toContain('Name 2<');
});

it('UIC-TABLE-17.1 reads the children only once per row without history', () => {
  const getChildRows = vi.fn(getChildren);
  const { html } = renderTable({ rows: lines(120), virtualized: true, getChildRows });
  expect(getChildRows).toHaveBeenCalledTimes(120);
  expect(html).toContain('Name 2<');
  expect(html).not.toContain('Name 3<');
});
