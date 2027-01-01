import { useMemo, useState } from 'react';
import {
  type LinkedChartLayout,
  type LinkedChartRadix,
  type LinkedChartSampleShape,
  LinkedLineChart,
} from '../../src/components/chart/index.js';
import { SegmentedChoice } from '../../src/components/segmented-choice/segmented-choice.js';
import { Switch } from '../../src/components/switch/switch.js';
import type { Tone } from '../../src/core/props.js';
import { powerUp, spi } from './chart-signal-data.js';
import { LabSection } from './chrome/index.js';

const seconds = (value: number) => `${value.toFixed(2)} s`;
const microseconds = (value: number) => `${value.toFixed(1)} µs`;

const shapes: LinkedChartSampleShape[] = [
  'circle',
  'square',
  'diamond',
  'triangle',
  'cross',
  'tick',
];
const tones = { state: undefined, warning: 'warning', info: 'info' } as const satisfies Record<
  string,
  Tone | undefined
>;

function choiceOf<const T extends string>(choices: readonly T[], value: string, fallback: T): T {
  return choices.find((choice) => choice === value) ?? fallback;
}

const radixChoices: readonly LinkedChartRadix[] = ['hex', 'dec', 'bin'];
const toneChoices: ReadonlyArray<keyof typeof tones> = ['state', 'warning', 'info'];

function PowerUp() {
  const [isSegments, setSegments] = useState(false);
  const [isOverlay, setOverlay] = useState(false);
  const [hasReadings, setReadings] = useState(true);
  const channels = useMemo(() => powerUp(isSegments), [isSegments]);
  const layout: LinkedChartLayout = isOverlay ? 'overlay' : 'stacked';
  return (
    <div data-lab-case="state-channels">
      <div role="group" aria-label="State channel options" className="signal-options">
        <Switch isSelected={isSegments} onChange={setSegments}>
          Mode as segments
        </Switch>
        <Switch isSelected={isOverlay} onChange={setOverlay}>
          Overlay
        </Switch>
        <Switch isSelected={hasReadings} onChange={setReadings}>
          Readings table
        </Switch>
      </div>
      <LinkedLineChart
        key={layout}
        label="Power-up"
        channels={channels}
        layout={layout}
        channelHeight={isOverlay ? 320 : 120}
        defaultCursors={[
          { id: 'A', value: 1 },
          { id: 'B', value: 5.5 },
        ]}
        readings={hasReadings ? 'table' : 'hidden'}
        formatX={seconds}
        xLabel="Time"
        allowsYZoom
        allowsYPan
      />
    </div>
  );
}

function SpiBus() {
  const [radix, setRadix] = useState<LinkedChartRadix>('hex');
  const [shape, setShape] = useState<LinkedChartSampleShape>('circle');
  const [tone, setTone] = useState<keyof typeof tones>('state');
  const channels = useMemo(
    () => spi({ radix, onRadixChange: setRadix }, { shape, tone: tones[tone] }),
    [radix, shape, tone],
  );
  return (
    <div data-lab-case="spi-bus">
      <div role="group" aria-label="SPI options" className="signal-options">
        <SegmentedChoice
          aria-label="Radix"
          sizing="content"
          options={[
            { id: 'hex', label: 'Hex' },
            { id: 'dec', label: 'Dec' },
            { id: 'bin', label: 'Bin' },
          ]}
          value={radix}
          onChange={(value) => setRadix(choiceOf(radixChoices, String(value), 'hex'))}
        />
        <SegmentedChoice
          aria-label="Point shape"
          sizing="content"
          options={shapes.map((id) => ({ id, label: id[0]?.toUpperCase() + id.slice(1) }))}
          value={shape}
          onChange={(value) => setShape(choiceOf(shapes, String(value), 'circle'))}
        />
        <SegmentedChoice
          aria-label="Point color"
          sizing="content"
          options={[
            { id: 'state', label: 'State color' },
            { id: 'warning', label: 'Warning' },
            { id: 'info', label: 'Info' },
          ]}
          value={tone}
          onChange={(value) => setTone(choiceOf(toneChoices, String(value), 'state'))}
        />
      </div>
      <LinkedLineChart
        label="SPI transfers"
        channels={channels}
        channelHeight={96}
        defaultCursors={[
          { id: 'A', value: 2 },
          { id: 'B', value: 10 },
        ]}
        formatX={microseconds}
        xLabel="Time"
      />
    </div>
  );
}

const styles = `
.signal-options { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; margin-block-end: 12px; }
`;

export function ChartSignalCases() {
  return (
    <>
      <style>{styles}</style>
      <LabSection
        title="State channels"
        description="A state channel names its states and holds each until the next sample: as steps, a level per state with floating Hi-Z dashed halfway up, or as labelled segments. Names show in each run that fits, in the cursor readings and on the axis; Fault draws in the danger tone."
      >
        <PowerUp />
      </LabSection>
      <LabSection
        title="SPI bus"
        description="Two SPI transfers: the clock, chip select, each data line's bits and the bytes decoded from them, with the start, the acknowledgement and the stop marked. Points mark where each data line is read: MOSI on the clock's rising edge, MISO 0.15 µs after it. Choose how values are written here, or from a decoded channel's axis menu."
      >
        <SpiBus />
      </LabSection>
    </>
  );
}
