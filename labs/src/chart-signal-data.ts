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

const i2cMarks: LinkedChartState[] = [
  { label: 'Start', tone: 'info' },
  { label: 'W' },
  { label: 'R' },
  { label: 'ACK', tone: 'success' },
  { label: 'NACK', tone: 'warning' },
  { label: 'Stop' },
];

/** The decoded row's marks by their index in `i2cMarks`. */
const i2cStart = 0;
const i2cWrite = 1;
const i2cRead = 2;
const i2cAck = 3;
const i2cNack = 4;
const i2cStop = 5;

/** An I2C capture, one bit every 10 µs: SCL and SDA levels and the decoded row. */
function createI2c() {
  const lines = { at: 5, scl: [at(0, 1)], sda: [at(0, 1)], decoded: [idle(0)] };
  const mark = (x: number, index: number) => lines.decoded.push(at(x, index));
  const bit = (high: boolean) => {
    const t = lines.at;
    lines.sda.push(at(t + 1, high ? 1 : 0));
    lines.scl.push(at(t + 5, 1), at(t + 10, 0));
    lines.at += 10;
  };
  return {
    lines,
    /** A start or repeated start: SDA falls while SCL is high. */
    start() {
      const t = lines.at;
      mark(t, i2cStart);
      lines.sda.push(at(t + 1, 1), at(t + 7.5, 0));
      lines.scl.push(at(t + 5, 1), at(t + 10, 0));
      lines.at += 10;
    },
    /** `count` bits of `value`, most significant first, decoded as one value. */
    value(value: number, count: number) {
      lines.decoded.push(word(lines.at, value));
      for (const index of range(count)) bit(((value >> (count - 1 - index)) & 1) === 1);
    },
    /** A one-bit field decoded as a mark: direction, ACK or NACK. */
    field(high: boolean, index: number) {
      mark(lines.at, index);
      bit(high);
    },
    /** A stop: SDA rises while SCL is high. */
    stop() {
      const t = lines.at;
      mark(t, i2cStop);
      lines.sda.push(at(t + 1, 0), at(t + 7.5, 1));
      lines.scl.push(at(t + 5, 1));
      lines.decoded.push(idle(t + 10));
      lines.at += 10;
    },
  };
}

/** A register write then a one-byte read through a repeated start, at 100 kHz. */
export function i2c(radix: LinkedChartRadix): LinkedChartChannel[] {
  const bus = createI2c();
  bus.start();
  bus.value(0x50, 7);
  bus.field(false, i2cWrite);
  bus.field(false, i2cAck);
  bus.value(0x10, 8);
  bus.field(false, i2cAck);
  bus.start();
  bus.value(0x50, 7);
  bus.field(true, i2cRead);
  bus.field(false, i2cAck);
  bus.value(0x5a, 8);
  bus.field(true, i2cNack);
  bus.stop();
  const { lines } = bus;
  const close = lines.at + 5;
  lines.scl.push(at(close, 1));
  lines.sda.push(at(close, 1));
  lines.decoded.push(idle(close));
  return [
    { id: 'scl', label: 'SCL', states: bitStates, stateNames: 'hidden', samples: lines.scl },
    {
      id: 'sda',
      label: 'SDA',
      states: bitStates,
      stateNames: 'hidden',
      sampling: { clock: 'scl', edge: 'rising', delay: 2.5 },
      samples: lines.sda,
    },
    {
      id: 'sda-bytes',
      label: 'SDA data',
      states: i2cMarks,
      bus: { bits: 8, radix },
      samples: lines.decoded,
    },
  ];
}
