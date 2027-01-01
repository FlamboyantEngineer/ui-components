// Choosing a drawn value: each bar and slice becomes a button, and the readout names the value the
// reader clicked or pressed Enter or Space on (specs/CHART.md, UIC-CHART-4.8).

import { useState } from 'react';
import {
  BarChart,
  type BarChartSeries,
  type ChartDatum,
  DonutChart,
} from '../../src/components/chart/index.js';
import type { Key } from '../../src/core/props.js';
import { LabSection } from './chrome/index.js';
import { LabOutput } from './lab-output.js';

const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
const boxes: BarChartSeries[] = [
  { id: 'packed', label: 'Packed', values: [12, 18, 15, 21] },
  { id: 'shipped', label: 'Shipped', values: [10, 16, 14, 19] },
];
const shelves = [
  { id: 'top', label: 'Top shelf', value: 40 },
  { id: 'middle', label: 'Middle shelf', value: 35 },
  { id: 'bottom', label: 'Bottom shelf', value: 25 },
];

function describe(datum: ChartDatum<Key>) {
  return `${datum.seriesLabel}, ${String(datum.at)}: ${String(datum.value)}`;
}

export function ChartActionCases() {
  const [chosen, setChosen] = useState('nothing yet');
  return (
    <LabSection
      title="Choosing a value"
      description="With onValueAction each bar and slice is a button: click one, or focus it and press Enter or Space, and the readout names it. The tooltip still opens."
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'start' }}>
        <div style={{ inlineSize: 360, maxInlineSize: '100%' }}>
          <BarChart
            label="Boxes by quarter"
            categories={quarters}
            series={boxes}
            height={200}
            onValueAction={(datum) => setChosen(describe(datum))}
          />
        </div>
        <DonutChart
          label="Stock by shelf"
          segments={shelves}
          diameter={140}
          onValueAction={(datum) => setChosen(describe(datum))}
        />
      </div>
      <LabOutput name="chosen value">{chosen}</LabOutput>
    </LabSection>
  );
}
