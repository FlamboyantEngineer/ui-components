import { render, screen } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../test/element-size.js';
import { CardGrid, CardGridItem } from '../components/card/card-grid.js';
import { BarChart } from '../components/chart/bar-chart.js';
import { CalendarHeatmap } from '../components/chart/calendar-heatmap.js';
import { LineChart } from '../components/chart/line-chart.js';
import { ScatterChart } from '../components/chart/scatter-chart.js';
import { DashboardGrid } from '../components/dashboard-grid/dashboard-grid.js';
import { DashboardTile } from '../components/dashboard-grid/dashboard-tile.js';
import type { DateTimeFieldVisibleMonths } from '../components/date-time-field/calendar-grid.js';
import { DockPanel, DockPanelPane } from '../components/dock-panel/dock-panel.js';
import { GridSizePicker } from '../components/grid-size-picker/grid-size-picker.js';
import { MultiDateField } from '../components/multi-date-field/multi-date-field.js';
import { NavigationRail } from '../components/navigation-rail/navigation-rail.js';
import { NumberField } from '../components/number-field/number-field.js';
import { PinInput } from '../components/pin-input/pin-input.js';
import { RelationMatrix } from '../components/relation-matrix/relation-matrix.js';
import { SplitView } from '../components/split-view/split-view.js';
import { Table } from '../components/table/table.js';
import { Timeline } from '../components/timeline/timeline.js';
import { Tour } from '../components/tour/tour.js';
import { TransferList } from '../components/transfer-list/transfer-list.js';
import { Tree } from '../components/tree/tree.js';

// Values a host may pass from storage or from a size measured before layout.
const oddValues = [0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, 1e9];

const items = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
];

const points = [
  {
    id: 'a',
    label: 'Alpha',
    points: [
      { id: 1, x: 1, y: 2 },
      { id: 2, x: 3, y: 4 },
    ],
  },
];

const itemColumns = [{ id: 'label', header: 'Label' }];

/** A stored setting typed as the prop it feeds, which the type cannot keep in range. */
function stored(value: number): DateTimeFieldVisibleMonths {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the test passes the out-of-range number a storage read could hand a host.
  return value as DateTimeFieldVisibleMonths;
}

/** Each component, drawn with an odd value, and the role of the control it draws. */
const cases = {
  'TransferList rowHeight': [
    'grid',
    (value) => <TransferList aria-label="Items" items={items} virtualized rowHeight={value} />,
  ],
  'Tree rowHeight': [
    'treegrid',
    (value) => (
      <Tree
        aria-label="Items"
        items={items}
        getTextValue={(item) => item.label}
        virtualized
        rowHeight={value}
      />
    ),
  ],
  'Table rowHeight': [
    'rowheader',
    (value) => (
      <Table aria-label="Items" rows={items} columns={itemColumns} virtualized rowHeight={value} />
    ),
  ],
  'Table estimatedRowHeight': [
    'rowheader',
    (value) => (
      <Table
        aria-label="Items"
        rows={items}
        columns={itemColumns}
        virtualized
        rowHeight="auto"
        estimatedRowHeight={value}
      />
    ),
  ],
  'RelationMatrix rowHeight and columnWidth': [
    'grid',
    (value) => (
      <RelationMatrix
        aria-label="Links"
        rows={items}
        columns={items}
        relations={[]}
        virtualized
        rowHeight={value}
        columnWidth={value}
      />
    ),
  ],
  'MultiDateField visibleMonths': [
    'grid',
    (value) => <MultiDateField label="Days" visibleMonths={stored(value)} />,
  ],
  'PinInput length': ['textbox', (value) => <PinInput label="Code" length={value} />],
  'GridSizePicker maxRows and maxColumns': [
    'grid',
    (value) => <GridSizePicker onSelect={() => {}} maxRows={value} maxColumns={value} />,
  ],
  'NumberField slider step': [
    'slider',
    (value) => (
      <NumberField label="Level" display="slider" range defaultValue={[2, 5]} step={value} />
    ),
  ],
  'NumberField slider bounds': [
    'slider',
    (value) => (
      <NumberField label="Level" display="slider" range minValue={value} maxValue={value * 2} />
    ),
  ],
  'CardGrid minItemSize': [
    'row',
    (value) => (
      <>
        {(['grid', 'waterfall'] as const).map((layout) => (
          <CardGrid
            key={layout}
            aria-label={layout}
            items={items}
            layout={layout}
            virtualized
            minItemSize={{ width: value, height: value }}
          >
            {(item) => <CardGridItem textValue={item.label}>{item.label}</CardGridItem>}
          </CardGrid>
        ))}
      </>
    ),
  ],
  'Timeline rowHeight': [
    'button',
    (value) => (
      <Timeline
        aria-label="Plan"
        rows={items}
        items={[
          { id: 'dig', rowId: 'a', label: 'Dig', start: '2026-03-02', end: '2026-03-06' },
          { id: 'sow', rowId: 'b', label: 'Sow', start: '2026-03-09', end: '2026-03-12' },
        ]}
        dependencies={[{ from: 'dig', to: 'sow' }]}
        rowHeight={value}
      />
    ),
  ],
  'DashboardGrid rowHeight': [
    'group',
    (value) => (
      <DashboardGrid
        aria-label="Overview"
        defaultLayout={[{ id: 'a', x: 0, y: 0, w: 4, h: 2 }]}
        rowHeight={value}
      >
        {() => <DashboardTile label="Alpha">Text</DashboardTile>}
      </DashboardGrid>
    ),
  ],
  'BarChart height': [
    'figure',
    (value) => (
      <BarChart
        label="Crates"
        categories={['Jan']}
        series={[{ id: 'a', label: 'Alpha', values: [3] }]}
        height={value}
      />
    ),
  ],
  'LineChart height': [
    'figure',
    (value) => <LineChart label="Crates" series={points} height={value} />,
  ],
  'ScatterChart height': [
    'figure',
    (value) => <ScatterChart label="Crates" series={points} height={value} />,
  ],
  'CalendarHeatmap cellSize': [
    'figure',
    (value) => (
      <CalendarHeatmap label="Days" days={[{ date: '2026-03-02', value: 2 }]} cellSize={value} />
    ),
  ],
  'NavigationRail widths': [
    'navigation',
    (value) => (
      <NavigationRail
        aria-label="Main"
        isResizable
        width={value}
        minWidth={value}
        maxWidth={value * 2}
      >
        Links
      </NavigationRail>
    ),
  ],
  'DockPanel sizes': [
    'separator',
    (value) => (
      <DockPanel label="Details" size={value} minSize={value} maxSize={value * 2}>
        <DockPanelPane id="notes" label="Notes" icon={<svg />}>
          Notes
        </DockPanelPane>
      </DockPanel>
    ),
  ],
} satisfies Record<string, [role: string, draw: (value: number) => ReactElement]>;

describe('number props', () => {
  for (const [name, [role, draw]] of Object.entries(cases)) {
    it(`UIC-COMPOSITION-7.1 ${name} draws its control for odd values`, () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      stubElementSize(600, 200);
      for (const value of oddValues) {
        const view = render(draw(value));
        expect(screen.getAllByRole(role).length, `${name} = ${String(value)}`).toBeGreaterThan(0);
        // No odd number reaches the page, as `NaN` in a coordinate or a style.
        expect(view.container.innerHTML, `${name} = ${String(value)}`).not.toMatch(/NaN|Infinity/);
        view.unmount();
      }
      warn.mockRestore();
    });
  }

  it('UIC-COMPOSITION-7.1 UIC-SPLIT-VIEW-2.2 SplitView starts from equal shares for a size that is no number', () => {
    render(
      <SplitView panes={[{ id: 'first' }, { id: 'second' }]} defaultSizes={[Number.NaN, 50]}>
        {[<p key="first">First</p>, <p key="second">Second</p>]}
      </SplitView>,
    );
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '50');
  });

  it('UIC-COMPOSITION-7.1 UIC-TOUR-2.4 Tour shows its first step for a defaultStep that is no number', () => {
    const steps = [{ target: '#missing', title: 'First', content: 'One' }];
    const view = render(<Tour steps={steps} isOpen={false} defaultStep={Number.NaN} />);
    view.rerender(<Tour steps={steps} isOpen defaultStep={Number.NaN} />);
    expect(screen.getByRole('dialog', { name: 'First' })).toBeInTheDocument();
  });

  it('UIC-COMPOSITION-7.1 UIC-NUMBER-FIELD-5.2 reports a value moved onto the grid once to an owner that keeps passing it', () => {
    const onChange = vi.fn();
    function Owner() {
      const [, setChanges] = useState(0);
      return (
        <NumberField
          label="Level"
          display="slider"
          step={3}
          value={4}
          onChange={(value) => {
            onChange(value);
            setChanges((count) => count + 1);
          }}
        />
      );
    }
    render(<Owner />);
    expect(onChange.mock.calls).toEqual([[3]]);
    expect(screen.getByRole('slider', { name: 'Level' })).toHaveValue('3');
  });
});
