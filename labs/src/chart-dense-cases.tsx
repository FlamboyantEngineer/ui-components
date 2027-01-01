import { useState } from 'react';
import { LineChart, type LineChartSeries } from '../../src/components/chart/index.js';
import { Switch } from '../../src/components/switch/switch.js';
import { LabSection } from './chrome/index.js';

/** A day of readings every few seconds: 20 000 values with a spike and a gap. */
const readings: LineChartSeries[] = [
  {
    id: 'load',
    label: 'Load',
    points: Array.from({ length: 20_000 }, (_, index) => ({
      x: index,
      y:
        index === 12_345
          ? 250
          : index >= 9000 && index < 9400
            ? null
            : 50 + 30 * Math.sin(index / 400) + (index % 13),
    })),
  },
];

function DenseSeries() {
  const [drawsEvery, setDrawsEvery] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [pointsAtRest, setPointsAtRest] = useState(true);
  return (
    <div data-lab-demo="dense-series">
      <Switch isSelected={drawsEvery} onChange={setDrawsEvery}>
        Draw every value
      </Switch>
      <Switch isSelected={showSummary} onChange={setShowSummary}>
        Show summary
      </Switch>
      <Switch isSelected={pointsAtRest} onChange={setPointsAtRest}>
        Points at rest
      </Switch>
      <LineChart
        label="Load over a day"
        series={readings}
        downsample={drawsEvery ? false : undefined}
        showSummary={showSummary}
        points={pointsAtRest ? 'all' : 'active'}
        formatOptions={{ maximumFractionDigits: 0 }}
      />
    </div>
  );
}

export function ChartDenseCases() {
  return (
    <LabSection
      title="Dense series"
      description="20 000 values, more than twice the plot's width, so the chart downsamples by itself: it draws each pixel column's first, lowest, highest and last value, so the spike and the gap stay while a few thousand points draw. Draw every value passes downsample={false}. Points at rest off asks for the active points only, so only the hovered or focused value and a value alone beside the gap keep a point, so the line reads as a line. Show summary renders the frame again without redrawing the plot, and the table, built only when shown, lists every value and draws the rows in view."
    >
      <DenseSeries />
    </LabSection>
  );
}
