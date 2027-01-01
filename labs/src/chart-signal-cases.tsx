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
import { i2c, powerUp, spi } from './chart-signal-data.js';
import { LabSection } from './chrome/index.js';
import { LiveCapture } from './live-capture.js';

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
const layouts: readonly LinkedChartLayout[] = ['stacked', 'overlay', 'rows'];
const toneChoices: ReadonlyArray<keyof typeof tones> = ['state', 'warning', 'info'];

function PowerUp() {
  const [isSegments, setSegments] = useState(false);
  const [layout, setLayout] = useState<LinkedChartLayout>('stacked');
  const [hasReadings, setReadings] = useState(true);
  const channels = useMemo(() => powerUp(isSegments), [isSegments]);
  return (
    <div data-lab-case="state-channels">
      <div role="group" aria-label="State channel options" className="signal-options">
        <Switch isSelected={isSegments} onChange={setSegments}>
          Mode as segments
        </Switch>
        <SegmentedChoice
          aria-label="Layout"
          sizing="content"
          options={[
            { id: 'stacked', label: 'Stacked' },
            { id: 'overlay', label: 'Overlay' },
            { id: 'rows', label: 'Rows' },
          ]}
          value={layout}
          onChange={(value) => setLayout(choiceOf(layouts, String(value), 'stacked'))}
        />
        <Switch isSelected={hasReadings} onChange={setReadings}>
          Readings table
        </Switch>
      </div>
      <LinkedLineChart
        key={layout}
        label="Power-up"
        channels={channels}
        layout={layout}
        channelHeight={layout === 'overlay' ? 320 : 120}
        rowHeight={48}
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

function I2cBus() {
  const [radix, setRadix] = useState<LinkedChartRadix>('hex');
  const channels = useMemo(() => i2c(radix), [radix]);
  return (
    <div data-lab-case="i2c-bus">
      <LinkedLineChart
        label="I2C transaction"
        channels={channels.map((channel) =>
          channel.bus ? { ...channel, bus: { ...channel.bus, onRadixChange: setRadix } } : channel,
        )}
        layout="rows"
        defaultCursors={[
          { id: 'A', value: 17.5 },
          { id: 'B', value: 97.5 },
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
      <LabSection
        title="I2C bus"
        description="Rows: every channel a compact row of one plot, named in the gutter. One I2C transaction at 100 kHz: a write of register 0x10 to device 0x50, then a repeated start and a one-byte read ended by NACK. SDA is read 2.5 µs after each rising SCL edge; the decoded row names start, direction, ACK, NACK and stop, shortened to a letter where a name does not fit until you zoom in."
      >
        <I2cBus />
      </LabSection>
      <LabSection
        title="Live capture"
        description="Three rows streaming at their own rates: the sensor every 50 ms, the counter every half second and the status now and then, each keeping its last 30 seconds. The view follows the newest sample with the last 10 seconds, filling from the left at first. Pan or zoom to hold the view; scroll back to the newest sample or press Live to follow again at your zoom. The status holds its last state up to the newest sample."
      >
        <LiveCapture />
      </LabSection>
    </>
  );
}
