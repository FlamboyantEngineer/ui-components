import { ColorLegend } from '../../src/components/chart/index.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const thermal = [
  { position: 0, color: 'oklch(0.45 0.15 265)' },
  { position: 0.35, color: 'oklch(0.7 0.12 200)' },
  { position: 0.65, color: 'oklch(0.85 0.15 95)' },
  { position: 1, color: 'oklch(0.6 0.2 30)' },
];

const roomTicks = [15, 18, 21, 24, 27, 30, 33, 35].map((value) => ({
  position: (value - 15) / 20,
  label: String(value),
}));

const swatches = [
  { label: 'Below 15', color: 'oklch(0.3 0.1 265)' },
  { label: 'Above 35', color: 'oklch(0.45 0.2 30)' },
  {
    label: 'Missing',
    pattern: (
      <svg viewBox="0 0 8 8" aria-hidden="true">
        <path d="M0 8 8 0M-2 2 2-2M6 10 10 6" stroke="currentColor" strokeWidth="1" />
      </svg>
    ),
  },
];

export function ChartColorLegendCases() {
  return (
    <div data-lab-family="color-legend">
      <LabSection
        title="Color legend"
        description="A ramp of the host's colors with ticks it names, a line at the comfort level and swatches for values off the ramp. Tick labels without room are hidden but stay in the description; narrow the horizontal legend to see them drop."
      >
        <StateMatrix
          axes={{ orientation: ['vertical', 'horizontal'] }}
          render={({ orientation }) => (
            <div
              style={
                orientation === 'horizontal'
                  ? {
                      inlineSize: '14rem',
                      resize: 'horizontal',
                      overflow: 'hidden',
                      paddingInline: '1rem',
                    }
                  : undefined
              }
            >
              <ColorLegend
                label="Room"
                unit="°C"
                orientation={orientation}
                stops={thermal}
                ticks={roomTicks}
                lines={[0.3]}
                swatches={swatches}
              />
            </div>
          )}
        />
      </LabSection>
      <LabSection
        title="Color legend without data"
        description="Fewer than two stops: the legend shows no data and keeps its swatches."
      >
        <ColorLegend
          label="Room"
          unit="°C"
          stops={thermal.slice(0, 1)}
          ticks={roomTicks}
          swatches={swatches.slice(2)}
        />
      </LabSection>
    </div>
  );
}
