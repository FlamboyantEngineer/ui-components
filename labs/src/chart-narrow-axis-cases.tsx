import { LineChart, type LineChartSeries } from '../../src/components/chart/index.js';
import { LabSection } from './chrome/index.js';

/** Visits on each day of one work week, Tuesday to Saturday. */
const week: LineChartSeries[] = [
  {
    id: 'visits',
    label: 'Visits',
    points: ['2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-10'].map(
      (x, index) => ({ x, y: [120, 180, 150, 210, 90][index] ?? 0 }),
    ),
  },
];

export function ChartNarrowAxisCases() {
  return (
    <LabSection
      title="Narrow time axis"
      description="A chart a few hundred pixels wide over one work week asks for three or four ticks, and no week or month starts inside it: the axis keeps every second day rather than no label at all (UIC-SCALES-2.4)."
    >
      <div data-lab-demo="chart-narrow-axis" style={{ inlineSize: 300 }}>
        <LineChart label="Visits this week" series={week} timeZone="UTC" />
      </div>
    </LabSection>
  );
}
