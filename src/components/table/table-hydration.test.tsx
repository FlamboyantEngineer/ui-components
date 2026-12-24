import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { hydrateServerHtml } from '../../../test/hydrate.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Line {
  id: string;
  name: string;
  children?: Line[];
}

const columns: TableColumn<Line>[] = [{ id: 'name', header: 'Name' }];
const rows: Line[] = Array.from({ length: 500 }, (_, index) => ({
  id: `line-${String(index)}`,
  name: `Line ${String(index)}`,
}));

function Lines() {
  return <Table aria-label="Lines" rows={rows} columns={columns} rowHeight={32} />;
}

function NestedLines() {
  const branch = { id: 'branch', name: 'Branch', children: rows };
  const root = { id: 'root', name: 'Root', children: [branch] };
  return (
    <Table
      aria-label="Lines"
      rows={[root]}
      columns={columns}
      rowHeight={32}
      getChildRows={(row: Line) => row.children}
      defaultExpandedKeys={['root', 'branch']}
      serverRowCount={3}
    />
  );
}

describe('Table hydration', () => {
  it.each([
    { role: 'grid', table: <Lines />, count: '501', limit: 20 },
    { role: 'treegrid', table: <NestedLines />, count: '503', limit: 1 },
  ])(
    'UIC-TABLE-7.3 hydrates the first rows of a $role, then virtualizes',
    async ({ role, table, count, limit }) => {
      stubElementSize(600, 200);
      const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { host: container, serverHtml } = await hydrateServerHtml(table);
      // The server draws the first rows as a plain table; the client virtualizes after hydrating.
      expect(serverHtml).toContain(`Line ${String(limit - 1)}<`);
      expect(serverHtml).not.toContain(`Line ${String(limit)}<`);
      expect(errors).not.toHaveBeenCalled();
      expect(await screen.findByRole('rowheader', { name: 'Line 0' })).toBeInTheDocument();
      expect(container.querySelector('.ui-table')).toHaveAttribute('data-virtualized', 'true');
      expect(screen.getByRole(role, { name: 'Lines' })).toHaveAttribute('aria-rowcount', count);
    },
  );
});
