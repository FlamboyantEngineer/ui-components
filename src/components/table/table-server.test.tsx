// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Line {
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

function renderTable(count: number) {
  const started = performance.now();
  // eslint-disable-next-line testing-library/render-result-naming-convention -- renderToString returns an HTML string, not a render result
  const html = renderToString(
    <UiProvider>
      <Table aria-label="Lines" rows={lines(count)} columns={columns} />
    </UiProvider>,
  );
  return { html, elapsed: performance.now() - started };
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
