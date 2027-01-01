// Sample signals for the linked line chart's state channel cases: a power-up capture, two SPI
// transfers and an I2C transaction.

import type {
  LinkedChartChannel,
  LinkedChartRadix,
  LinkedChartSample,
  LinkedChartSampleShape,
  LinkedChartState,
} from '../../src/components/chart/index.js';
import type { Tone } from '../../src/core/props.js';

/** A small, repeatable noise in [0, 1) from an integer. */
function noise(n: number) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43_758.5453;
  return x - Math.floor(x);
}

const at = (x: number, y: number | null): LinkedChartSample => ({ x, y });
const held = (pairs: ReadonlyArray<readonly [number, number]>) => pairs.map(([x, y]) => at(x, y));

export const enableStates: LinkedChartState[] = [
  { label: 'OFF' },
  { label: 'ON', tone: 'success' },
  { label: 'Hi-Z', isFloating: true },
];

export const modeStates: LinkedChartState[] = [
  { label: 'Idle' },
  { label: 'Start', tone: 'info' },
  { label: 'Run', tone: 'success' },
  { label: 'Fault', tone: 'danger' },
];

export const bitStates: LinkedChartState[] = [{ label: '0' }, { label: '1' }];

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** A power-up: the supply rises, enable comes on, the mode runs, faults and recovers. */
export function powerUp(segments: boolean): LinkedChartChannel[] {
  const voltage = range(1001).map((i) => {
    const t = i / 100;
    return at(t, 3.3 * (1 - Math.exp(-t * 1.4)) + 0.08 * Math.sin(t * 9));
  });
  return [
    { id: 'supply', label: 'Supply', unit: 'V', samples: voltage },
    {
      id: 'enable',
      label: 'Enable',
      states: enableStates,
      samples: held([
        [0, 2],
        [0.6, 0],
        [1.2, 1],
        [6.5, 0],
        [7.4, 1],
        [9.2, 2],
      ]),
    },
    {
      id: 'mode',
      label: 'Mode',
      states: modeStates,
      stateStyle: segments ? 'segments' : 'steps',
      samples: held([
        [0, 0],
        [1.2, 1],
        [2.4, 2],
        [5.1, 3],
        [5.9, 0],
        [7.4, 1],
        [8, 2],
      ]),
    },
  ];
}

/** The byte a device sends to acknowledge a command, named ACK on the decoded row. */
const ack = 0x06;

const transfers = [
  { at: 1, mosi: [0x9f, 0x00, 0x00], miso: [ack, 0xef, 0x40] },
  { at: 35, mosi: [0x05, 0x00], miso: [ack, 0x02] },
];

const busMarks: LinkedChartState[] = [
  { label: 'Start', tone: 'info' },
  { label: 'ACK', tone: 'success' },
  { label: 'Stop' },
];

interface SpiLines {
  clock: LinkedChartSample[];
  select: LinkedChartSample[];
  mosi: LinkedChartSample[];
  miso: LinkedChartSample[];
  mosiBus: LinkedChartSample[];
  misoBus: LinkedChartSample[];
}

const idle = (x: number): LinkedChartSample => ({ x, y: null });
const word = (x: number, value: number): LinkedChartSample => ({ x, y: null, value });

function addTransfer(lines: SpiLines, transfer: (typeof transfers)[number]) {
  lines.select.push(at(transfer.at, 0));
  lines.mosiBus.push(at(transfer.at, 0));
  lines.misoBus.push(at(transfer.at, 0));
  const first = transfer.at + 3;
  transfer.mosi.forEach((out, index) => {
    const back = transfer.miso[index] ?? 0;
    const start = first + 8 * index;
    lines.mosiBus.push(word(start, out));
    lines.misoBus.push(back === ack ? at(start, 1) : word(start, back));
    for (const bit of range(8)) {
      const t = start + bit;
      lines.clock.push(at(t, 0), at(t + 0.5, 1));
      lines.mosi.push(at(t, (out >> (7 - bit)) & 1));
      lines.miso.push(at(t, (back >> (7 - bit)) & 1));
    }
  });
  const end = first + 8 * transfer.mosi.length;
  lines.clock.push(at(end, 0));
  lines.mosi.push(at(end, 0));
  lines.miso.push(at(end, 2));
  lines.mosiBus.push(at(end, 2));
  lines.misoBus.push(at(end, 2));
  lines.select.push(at(end + 3, 1));
  lines.mosiBus.push(idle(end + 3));
  lines.misoBus.push(idle(end + 3));
}

export interface SampleMarkChoice {
  shape: LinkedChartSampleShape;
  tone: Tone | undefined;
}

/** Two SPI transfers (mode 0, MSB first, a bit a microsecond): clock, select, lines and bytes. */
export function spi(
  radix: { radix: LinkedChartRadix; onRadixChange: (radix: LinkedChartRadix) => void },
  mark: SampleMarkChoice,
): LinkedChartChannel[] {
  const lines: SpiLines = {
    clock: [at(0, 0)],
    select: [at(0, 1)],
    mosi: [at(0, 0)],
    miso: [at(0, 2)],
    mosiBus: [idle(0)],
    misoBus: [idle(0)],
  };
  for (const transfer of transfers) addTransfer(lines, transfer);
  for (const line of [lines.clock, lines.select, lines.mosi, lines.miso])
    line.push(at(60, line.at(-1)?.y ?? 0));
  lines.mosiBus.push(idle(60));
  lines.misoBus.push(idle(60));
  const bus = { bits: 8, ...radix };
  return [
    { id: 'clk', label: 'CLK', states: bitStates, stateNames: 'hidden', samples: lines.clock },
    {
      id: 'cs',
      label: 'CS',
      states: [{ label: 'Active', tone: 'info' }, { label: 'Idle' }],
      samples: lines.select,
    },
    {
      id: 'mosi',
      label: 'MOSI',
      states: bitStates,
      stateNames: 'hidden',
      sampling: { clock: 'clk', edge: 'rising', ...mark },
      samples: lines.mosi,
    },
    { id: 'mosi-bytes', label: 'MOSI data', states: busMarks, bus, samples: lines.mosiBus },
    {
      id: 'miso',
      label: 'MISO',
      states: [...bitStates, { label: 'Hi-Z', isFloating: true }],
      stateNames: 'hidden',
      sampling: { clock: 'clk', edge: 'rising', delay: 0.15, ...mark },
      samples: lines.miso,
    },
    { id: 'miso-bytes', label: 'MISO data', states: busMarks, bus, samples: lines.misoBus },
  ];
}

/** Eight data lines of random bits, for a wide logic capture. */
export function dataLines(count: number): LinkedChartChannel[] {
  return range(count).map((bit) => ({
    id: 'd' + String(bit),
    label: 'D' + String(bit),
    states: bitStates,
    samples: range(40).map((i) => at(i / 4, noise(bit * 97 + i) > 0.5 ? 1 : 0)),
  }));
}
