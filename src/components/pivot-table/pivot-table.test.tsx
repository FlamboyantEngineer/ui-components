import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { expectRootProps } from '../../../test/root-props.js';
import { UiProvider } from '../../core/provider.js';
import type { PivotLayout } from '../../utils/pivot.js';
import { requireDefined } from '../../utils/require-defined.js';
import { type PivotSort, PivotTable, type PivotTableField } from './pivot-table.js';

const sales = [
  { region: 'North', fruit: 'Apple', year: 2025, boxes: 10, price: 2 },
  { region: 'North', fruit: 'Pear', year: 2024, boxes: 4, price: 3 },
  { region: 'North', fruit: 'Apple', year: 2024, boxes: 6, price: 2.5 },
  { region: 'South', fruit: 'Apple', year: 2025, boxes: 1200, price: 1.5 },
  { region: '', fruit: 'Plum', year: 2025, boxes: 3, price: 4 },
];

const fields: PivotTableField[] = [
  { id: 'region', label: 'Region' },
  { id: 'fruit', label: 'Fruit' },
  { id: 'year', label: 'Year', formatKey: (key) => `FY${String(key).slice(2)}` },
  { id: 'boxes', label: 'Boxes', aggregate: 'sum' },
  {
    id: 'price',
    label: 'Price',
    formatOptions: { style: 'currency', currency: 'EUR' },
  },
];

const byRegionAndYear: PivotLayout = {
  rows: ['region'],
  columns: ['year'],
  values: [{ field: 'boxes' }],
};

const headerTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('thead tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent),
  );
const rowTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('tbody tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent),
  );
const footerTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('tfoot td, tfoot th')].map((cell) => cell.textContent);

const cards = (zone: string) =>
  [...screen.getByRole('grid', { name: zone }).querySelectorAll('.ui-board__card')].map(
    (row) => row.textContent,
  );

// Full React Aria tables and boards are slow in jsdom on a busy machine.
describe('PivotTable', { timeout: 20_000 }, () => {
  it('UIC-PIVOT-TABLE-1.1 heads a row with the day of its dates in the provider time zone', () => {
    render(
      <UiProvider timeZone="America/New_York">
        <PivotTable
          aria-label="Deliveries"
          records={[{ at: new Date('2026-03-01T03:00Z') }, { at: new Date('2026-03-01T02:00Z') }]}
          fields={[{ id: 'at', label: 'Day' }]}
          defaultLayout={{
            rows: ['at'],
            columns: [],
            values: [{ field: 'at', aggregate: 'count' }],
          }}
        />
      </UiProvider>,
    );
    expect(screen.getByRole('row', { name: /^2026-02-28/ })).toHaveTextContent('2026-02-282');
  });

  it('UIC-PIVOT-TABLE-2.1 UIC-PIVOT-TABLE-2.2 UIC-PIVOT-TABLE-2.3 draws a row per group and a column per key', () => {
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        defaultLayout={byRegionAndYear}
      />,
    );
    const table = screen.getByRole('grid', { name: 'Sales' });
    expect(table.closest('.ui-pivot-table__table')).toHaveClass('ui-table');
    expect(headerTexts(container)).toEqual([
      ['', 'Sum of Boxes', ''],
      ['Region', 'FY24', 'FY25', 'Total'],
    ]);
    expect(rowTexts(container)).toEqual([
      ['North', '10', '10', '20'],
      ['South', '', '1,200', '1,200'],
      ['(empty)', '', '3', '3'],
    ]);
    expect(screen.getByRole('columnheader', { name: 'Sum of Boxes' })).toHaveAttribute(
      'scope',
      'colgroup',
    );
    expect(screen.getByRole('rowheader', { name: 'North' })).toBeInTheDocument();
    const north = screen.getByRole('row', { name: 'North' });
    expect(north.querySelector('.ui-pivot-table__key')).toHaveTextContent('North');
    const values = [...north.querySelectorAll('.ui-pivot-table__value')];
    expect(values.map((value) => value.hasAttribute('data-total'))).toEqual([false, false, true]);
    expectHooksMatchSpec(container, 'PIVOT-TABLE', { slots: ['table', 'key', 'value'] });
  });

  it('UIC-PIVOT-TABLE-2.2 UIC-PIVOT-TABLE-2.3 groups several values under each column', () => {
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        layout={{
          rows: ['fruit'],
          columns: ['year'],
          values: [
            { field: 'boxes', aggregate: 'count' },
            { field: 'price', aggregate: 'average' },
            { field: 'region', aggregate: (values) => new Set(values).size, label: 'Regions' },
          ],
        }}
      />,
    );
    expect(headerTexts(container)).toEqual([
      ['', 'FY24', 'FY25', 'Total'],
      [
        'Fruit',
        'Count of Boxes',
        'Average of Price',
        'Regions',
        'Count of Boxes',
        'Average of Price',
        'Regions',
        'Count of Boxes',
        'Average of Price',
        'Regions',
      ],
    ]);
    expect(rowTexts(container)[0]).toEqual([
      'Apple',
      '1',
      '€2.50',
      '1',
      '2',
      '€1.75',
      '2',
      '3',
      '€2.00',
      '2',
    ]);
    expect(screen.getByRole('columnheader', { name: 'Total' })).toHaveAttribute(
      'scope',
      'colgroup',
    );
  });

  it('UIC-PIVOT-TABLE-2.4 sums columns in a summary row, or in one row without row fields', () => {
    const { container, rerender } = render(
      <PivotTable aria-label="Sales" records={sales} fields={fields} layout={byRegionAndYear} />,
    );
    expect(footerTexts(container)).toEqual(['Total', '10', '1,213', '1,223']);
    expect(container.querySelector('tfoot .ui-pivot-table__key')).toHaveAttribute(
      'data-total',
      'true',
    );
    rerender(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        layout={{ rows: [], columns: [], values: [{ field: 'price', aggregate: 'max' }] }}
      />,
    );
    expect(headerTexts(container)).toEqual([['Rows', 'Maximum of Price']]);
    expect(rowTexts(container)).toEqual([['Total', '€4.00']]);
    expect(container.querySelector('tfoot')).toBeNull();
  });

  it('UIC-PIVOT-TABLE-2.3 UIC-PIVOT-TABLE-2.4 marks every cell of the one row without row fields as a total', () => {
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        layout={{ rows: [], columns: ['year'], values: [{ field: 'boxes' }] }}
      />,
    );
    const cells = [
      ...container.querySelectorAll('tbody .ui-pivot-table__key, tbody .ui-pivot-table__value'),
    ];
    expect(cells.map((cell) => `${cell.textContent}:${cell.getAttribute('data-total')}`)).toEqual([
      'Total:true',
      '10:true',
      '1,213:true',
      '1,223:true',
    ]);
  });

  it('UIC-PIVOT-TABLE-2.5 reports and takes group keys that hold spaces as they are', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const records = [
      { region: 'North East', fruit: 'Apple', boxes: 1 },
      { region: 'South', fruit: 'Pear', boxes: 2 },
    ];
    const layout: PivotLayout = { rows: ['region', 'fruit'], columns: [], values: [] };
    render(
      <PivotTable
        aria-label="Spaced"
        records={records}
        fields={fields}
        layout={layout}
        onExpandedChange={onExpandedChange}
      />,
    );
    const spaced = screen.getByRole('treegrid', { name: 'Spaced' });
    await user.click(within(spaced).getByRole('button', { name: 'Expand North East' }));
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['["North East"]']));
    render(
      <PivotTable
        aria-label="Controlled"
        records={records}
        fields={fields}
        layout={layout}
        expandedKeys={['["North East"]']}
      />,
    );
    const controlled = screen.getByRole('treegrid', { name: 'Controlled' });
    expect(within(controlled).getByRole('row', { name: /Apple$/ })).toBeInTheDocument();
    expect(within(controlled).queryByRole('row', { name: /Pear$/ })).not.toBeInTheDocument();
  });

  it('UIC-PIVOT-TABLE-2.5 nests inner groups under expandable outer groups', async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const layout: PivotLayout = {
      rows: ['region', 'fruit'],
      columns: [],
      values: [{ field: 'boxes' }],
    };
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        layout={layout}
        onExpandedChange={onExpandedChange}
      />,
    );
    expect(screen.getByRole('treegrid', { name: 'Sales' })).toBeInTheDocument();
    expect(rowTexts(container).map((row) => row[0])).toEqual(['North', 'South', '(empty)']);
    const north = screen.getByRole('row', { name: /North$/ });
    expect(north).toHaveAttribute('aria-expanded', 'false');
    await user.click(within(north).getByRole('button', { name: 'Expand North' }));
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['["North"]']));
    expect(rowTexts(container)).toEqual([
      ['North', '20'],
      ['Apple', '16'],
      ['Pear', '4'],
      ['South', '1,200'],
      ['(empty)', '3'],
    ]);
    expect(screen.getByRole('row', { name: /Apple$/ })).toHaveAttribute('aria-level', '2');
    render(
      <PivotTable
        aria-label="Expanded"
        records={sales}
        fields={fields}
        layout={layout}
        defaultExpandedKeys={['["South"]']}
      />,
    );
    const expanded = screen.getByRole('treegrid', { name: 'Expanded' });
    expect(within(expanded).getAllByRole('row', { name: /Apple$/ })).toHaveLength(1);
  });

  it('UIC-PIVOT-TABLE-1.1 UIC-PIVOT-TABLE-1.2 draws fields a record lacks as empty, whatever their names', () => {
    const { container } = render(
      <PivotTable
        aria-label="Notes"
        records={[{}, { constructor: 'Kept', toString: 'yes' }]}
        fields={[
          { id: 'constructor', label: 'Maker' },
          { id: 'toString', label: 'Text' },
        ]}
        layout={{
          rows: ['constructor'],
          columns: [],
          values: [{ field: 'toString', aggregate: 'count' }],
        }}
      />,
    );
    expect(container).not.toHaveTextContent('native code');
    expect(rowTexts(container)).toEqual([
      ['Kept', '1'],
      ['(empty)', '0'],
    ]);
  });

  it('UIC-PIVOT-TABLE-2.6 sorts groups by a column on a header press', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <PivotTable aria-label="Sales" records={sales} fields={fields} layout={byRegionAndYear} />,
    );
    const total = screen.getByRole('columnheader', { name: 'Total' });
    await user.click(total);
    expect(rowTexts(container).map((row) => row[0])).toEqual(['(empty)', 'North', 'South']);
    await user.click(total);
    expect(rowTexts(container).map((row) => row[0])).toEqual(['South', 'North', '(empty)']);
    await user.click(screen.getByRole('columnheader', { name: 'Region' }));
    expect(rowTexts(container).map((row) => row[0])).toEqual(['North', 'South', '(empty)']);
  });

  it('UIC-PIVOT-TABLE-3.1 UIC-PIVOT-TABLE-3.2 draws the field chooser as a board of zones', () => {
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        defaultLayout={{ rows: ['region'], columns: [], values: [{ field: 'boxes' }] }}
        fieldChooser
      />,
    );
    const chooser = screen.getByRole('group', { name: 'Pivot fields' });
    expect(chooser).toHaveClass('ui-board', 'ui-pivot-table__chooser');
    expect(cards('Fields')).toEqual(['Fruit', 'Year', 'Price']);
    expect(cards('Rows')).toEqual(['Region']);
    expect(cards('Columns')).toEqual([]);
    expect(
      within(screen.getByRole('grid', { name: 'Columns' })).getByText('No fields'),
    ).toBeInTheDocument();
    const value = within(screen.getByRole('grid', { name: 'Values' })).getByRole('row');
    expect(value.querySelector('.ui-pivot-table__field')).toHaveAttribute('data-zone', 'values');
    expect(value.querySelector('.ui-pivot-table__field-label')).toHaveTextContent('Boxes');
    expectHooksMatchSpec(container, 'PIVOT-TABLE', {
      slots: ['chooser', 'field', 'field-label', 'aggregate'],
    });
  });

  it('UIC-PIVOT-TABLE-3.3 moves a field to another zone by keyboard and reports the layout', async () => {
    const user = userEvent.setup();
    const onLayoutChange = vi.fn();
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        defaultLayout={byRegionAndYear}
        onLayoutChange={onLayoutChange}
        fieldChooser
      />,
    );
    act(() => screen.getByRole('row', { name: 'Fruit' }).focus());
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    expect(onLayoutChange).toHaveBeenLastCalledWith({
      rows: ['fruit', 'region'],
      columns: ['year'],
      values: [{ field: 'boxes' }],
    });
    expect(screen.getByRole('treegrid', { name: 'Sales' })).toBeInTheDocument();
    expect(requireDefined(headerTexts(container).at(-1))[0]).toBe('Fruit / Region');
  });

  it('UIC-PIVOT-TABLE-3.4 picks a value aggregation from its card', async () => {
    const user = userEvent.setup();
    const onLayoutChange = vi.fn();
    render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        defaultLayout={{
          rows: ['region'],
          columns: [],
          values: [{ field: 'boxes' }, { field: 'price', aggregate: () => 1 }],
        }}
        onLayoutChange={onLayoutChange}
        fieldChooser
      />,
    );
    const picker = screen.getByRole('button', { name: /Aggregation of Boxes/ });
    expect(picker.closest('.ui-pivot-table__aggregate')).toHaveClass('ui-select-field');
    expect(screen.queryByRole('button', { name: /Aggregation of Price/ })).not.toBeInTheDocument();
    await user.click(picker);
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Sum',
      'Count',
      'Minimum',
      'Maximum',
      'Average',
    ]);
    await user.click(screen.getByRole('option', { name: 'Maximum' }));
    expect(requireDefined(onLayoutChange.mock.lastCall)[0].values[0]).toEqual({
      field: 'boxes',
      aggregate: 'max',
    });
    expect(screen.getByRole('columnheader', { name: 'Maximum of Boxes' })).toBeInTheDocument();
  });

  it('UIC-PIVOT-TABLE-4.1 forwards the class name, id, caller data attributes and ref', () => {
    expectRootProps(
      (props) => <PivotTable {...props} aria-label="Sales" records={sales} fields={fields} />,
      'ui-pivot-table',
      'PIVOT-TABLE',
    );
  });

  it('UIC-PIVOT-TABLE-2.8 passes virtualization to its table', () => {
    const { container, rerender } = render(
      <PivotTable aria-label="Sales" records={sales} fields={fields} layout={byRegionAndYear} />,
    );
    const table = () => container.querySelector('.ui-pivot-table__table');
    expect(table()).not.toHaveAttribute('data-virtualized');
    rerender(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        layout={byRegionAndYear}
        virtualized
        rowHeight={36}
      />,
    );
    expect(table()).toHaveAttribute('data-virtualized', 'true');
    expect(screen.getByRole('grid', { name: 'Sales' })).toBeInTheDocument();
  });

  it('UIC-PIVOT-TABLE-2.6 takes and reports the sort in pivot terms', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    const sorted = (sort: PivotSort | null, layout = byRegionAndYear) => (
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        layout={layout}
        sort={sort}
        onSortChange={onSortChange}
      />
    );
    const firstColumn = () => rowTexts(view.container).map((row) => row[0]);
    const view = render(sorted({ by: 'value', value: 'boxes', direction: 'descending' }));
    expect(firstColumn()).toEqual(['South', 'North', '(empty)']);
    expect(screen.getByRole('columnheader', { name: /Total/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    view.rerender(sorted({ by: 'value', value: 'boxes', column: [2024], direction: 'descending' }));
    expect(firstColumn()[0]).toBe('North');
    await user.click(screen.getByRole('columnheader', { name: 'Region' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ by: 'rows', direction: 'ascending' });
    // The 2024 column leaves with the year field, and its sort with it.
    view.rerender(
      sorted(
        { by: 'value', value: 'boxes', column: [2024], direction: 'descending' },
        { rows: ['region'], columns: [], values: [{ field: 'boxes' }] },
      ),
    );
    expect(onSortChange).toHaveBeenLastCalledWith(null);
  });

  it('UIC-PIVOT-TABLE-2.6 sorts two values over one field apart', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        defaultLayout={{
          rows: ['region'],
          columns: [],
          values: [{ field: 'boxes' }, { field: 'boxes', aggregate: 'count' }],
        }}
        onSortChange={onSortChange}
      />,
    );
    const count = screen.getByRole('columnheader', { name: /Count of/ });
    const sum = screen.getByRole('columnheader', { name: /Sum of/ });
    const counts = () => rowTexts(container).map((row) => row[2]);
    await user.click(count);
    expect(count).toHaveAttribute('aria-sort', 'ascending');
    expect(sum).toHaveAttribute('aria-sort', 'none');
    expect(onSortChange).toHaveBeenLastCalledWith({
      by: 'value',
      value: 'boxes#2',
      direction: 'ascending',
    });
    expect(counts()).toEqual(['1', '1', '3']);
    await user.click(count);
    expect(count).toHaveAttribute('aria-sort', 'descending');
    expect(counts()).toEqual(['3', '1', '1']);
    await user.click(count);
    expect(onSortChange).toHaveBeenLastCalledWith(null);
    // The first value over a field keeps the field as its name, so stored sorts still work.
    await user.click(sum);
    expect(sum).toHaveAttribute('aria-sort', 'ascending');
    expect(onSortChange).toHaveBeenLastCalledWith({
      by: 'value',
      value: 'boxes',
      direction: 'ascending',
    });
  });

  it('UIC-PIVOT-TABLE-2.6 never names a value by another value’s id', () => {
    render(
      <PivotTable
        aria-label="Sales"
        records={sales}
        fields={fields}
        layout={{
          rows: ['region'],
          columns: [],
          values: [
            { field: 'boxes', label: 'First' },
            { field: 'boxes', label: 'Second' },
            { id: 'boxes#2', field: 'boxes', label: 'Third' },
          ],
        }}
        sort={{ by: 'value', value: 'boxes#2', direction: 'ascending' }}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'Third' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(screen.getByRole('columnheader', { name: 'Second' })).toHaveAttribute(
      'aria-sort',
      'none',
    );
  });

  it('UIC-PIVOT-TABLE-2.6 keeps a sort whose column has not been drawn yet, while records load', () => {
    const onSortChange = vi.fn();
    const sort: PivotSort = {
      by: 'value',
      value: 'boxes',
      column: [2024],
      direction: 'descending',
    };
    const loading = (records: typeof sales, isLoading: boolean) => (
      <PivotTable
        aria-label="Sales"
        records={records}
        fields={fields}
        layout={byRegionAndYear}
        sort={{ ...sort }}
        onSortChange={onSortChange}
        loadingState={isLoading ? 'loading' : undefined}
      />
    );
    const view = render(loading([], true));
    view.rerender(loading([], true));
    view.rerender(loading([], false));
    view.rerender(loading(sales, false));
    expect(onSortChange).not.toHaveBeenCalled();
    expect(rowTexts(view.container).map((row) => row[0])[0]).toBe('North');
    expect(screen.getByRole('columnheader', { name: /FY24/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('UIC-PIVOT-TABLE-2.6 sorts by a default sort once its records arrive', () => {
    const defaults = (records: typeof sales) => (
      <PivotTable
        aria-label="Sales"
        records={records}
        fields={fields}
        layout={byRegionAndYear}
        defaultSort={{ by: 'value', value: 'boxes', column: [2024], direction: 'descending' }}
      />
    );
    const view = render(defaults([]));
    view.rerender(defaults(sales));
    expect(screen.getByRole('columnheader', { name: /FY24/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('UIC-PIVOT-TABLE-2.1 passes the status, size and header props to its table', () => {
    const { container } = render(
      <PivotTable
        aria-label="Sales"
        records={[]}
        fields={fields}
        layout={byRegionAndYear}
        emptyState="No sales yet"
        size="sm"
        stickyHeader
      />,
    );
    expect(screen.getByText('No sales yet')).toBeInTheDocument();
    const table = container.querySelector('.ui-pivot-table__table');
    expect(table).toHaveAttribute('data-size', 'sm');
    expect(table).toHaveAttribute('data-sticky-header', 'true');
  });
});
