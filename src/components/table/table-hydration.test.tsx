import { act, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Line {
  id: string;
  name: string;
}

const columns: TableColumn<Line>[] = [{ id: 'name', header: 'Name' }];
const rows: Line[] = Array.from({ length: 500 }, (_, index) => ({
  id: `line-${String(index)}`,
  name: `Line ${String(index)}`,
}));

function Lines() {
  return <Table aria-label="Lines" rows={rows} columns={columns} rowHeight={32} />;
}

describe('Table hydration', () => {
  it('UIC-TABLE-7.3 hydrates the first rows of a table that virtualizes, then virtualizes', async () => {
    // React Aria's virtualizer treats an unmocked test DOM as infinitely large.
    const sizes = { clientWidth: 600, clientHeight: 200 };
    for (const [name, value] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
    }
    // eslint-disable-next-line testing-library/render-result-naming-convention -- renderToString returns an HTML string, not a render result
    const markup = renderToString(<Lines />);
    // The server draws the first rows as a plain table; the client virtualizes after hydrating.
    expect(markup).toContain('Line 19<');
    expect(markup).not.toContain('Line 20<');
    const container = document.createElement('div');
    container.innerHTML = markup;
    document.body.append(container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const root = await act(() => hydrateRoot(container, <Lines />));
      expect(errors).not.toHaveBeenCalled();
      expect(await screen.findByRole('rowheader', { name: 'Line 0' })).toBeInTheDocument();
      expect(container.querySelector('.ui-table')).toHaveAttribute('data-virtualized', 'true');
      expect(screen.getByRole('grid', { name: 'Lines' })).toHaveAttribute('aria-rowcount', '501');
      act(() => root.unmount());
    } finally {
      errors.mockRestore();
      container.remove();
      for (const name of Object.keys(sizes)) Reflect.deleteProperty(HTMLElement.prototype, name);
    }
  });
});
