import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countCommits } from '../../../test/render-counts.js';
import type { PivotLayout } from '../../utils/pivot.js';
import { PivotTable, type PivotTableField } from './pivot-table.js';

const records = [
  { region: 'North', fruit: 'Apple', boxes: 10, price: 2 },
  { region: 'North', fruit: 'Pear', boxes: 4, price: 3 },
  { region: 'South', fruit: 'Apple', boxes: 12, price: 1.5 },
];
const fields: PivotTableField[] = [
  { id: 'region', label: 'Region' },
  { id: 'fruit', label: 'Fruit' },
  { id: 'boxes', label: 'Boxes' },
  { id: 'price', label: 'Price', formatOptions: { style: 'currency', currency: 'EUR' } },
];
const layout: PivotLayout = {
  rows: ['region', 'fruit'],
  columns: [],
  values: [{ field: 'boxes' }, { field: 'price' }],
};

const tree = (expandedKeys: string[], className: string) => (
  <PivotTable
    aria-label="Sales"
    className={className}
    records={records}
    fields={fields}
    layout={layout}
    expandedKeys={expandedKeys}
  />
);

describe('PivotTable table identity', () => {
  it('UIC-PIVOT-TABLE-2.7 keeps the table inputs, so an unrelated render or an expansion redraws no existing row', async () => {
    const { rerender } = render(tree([], 'first'));
    const restyled = await countCommits(() => {
      rerender(tree([], 'second'));
    });
    expect(restyled.drawn).not.toHaveProperty('TableDataRow');
    expect(restyled.drawn).not.toHaveProperty('TableDataCell');
    const expanded = await countCommits(() => {
      rerender(tree(['["North"]'], 'second'));
    });
    expect(expanded.drawn).not.toHaveProperty('TableDataRow');
    expect(expanded.drawn).not.toHaveProperty('TableDataCell');
    expect(screen.getByRole('row', { name: /Pear/ })).toBeVisible();
  });

  it('UIC-PIVOT-TABLE-2.7 draws nothing when its parent renders again with the same props', async () => {
    const props = {
      'aria-label': 'Sales',
      records,
      fields,
      layout,
      defaultSort: { by: 'rows', direction: 'ascending' } as const,
    };
    const { rerender } = render(<PivotTable {...props} />);
    const again = await countCommits(() => {
      rerender(<PivotTable {...props} />);
    });
    expect(Object.keys(again.drawn)).toEqual([]);
  });
});
