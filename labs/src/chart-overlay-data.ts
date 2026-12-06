import {
  type LinkedChartBandSample,
  type LinkedChartChannel,
  type LinkedChartCursor,
  type LinkedChartHighlight,
  type LinkedChartSample,
  sampleLinkedChannel,
} from '../../src/components/chart/index.js';
import type { Key } from '../../src/core/props.js';

/** Sample interval and span of the capture, in seconds. */
const step = 20e-9;
const span = 100e-6;
const count = Math.round(span / step) + 1;
/** Where the pulse actually starts in the acquired data. */
const onset = 12e-6;

const voltageShape = (t: number) =>
  t < 0 ? 0 : 5.6 * (Math.exp(-t / 28e-6) - Math.exp(-t / 2.4e-6));
const currentShape = (t: number) =>
  t < 0 ? 0 : 1.9 * Math.exp(-t / 22e-6) * Math.sin((2 * Math.PI * t) / 48e-6);
const ripple = (i: number, amount: number) => amount * Math.sin(i / 7) * Math.cos(i / 31);

function acquire(shape: (t: number) => number, offset: number, noise: number) {
  return Array.from({ length: count }, (_, i): LinkedChartSample => {
    const x = i * step;
    return { x, y: offset + shape(x - onset) + ripple(i, noise) };
  });
}

const voltageSamples = acquire(voltageShape, 0.2, 0.03);
const currentSamples = acquire(currentShape, 0.05, 0.01);
const probeSamples = acquire((t) => 0.92 * voltageShape(t - 0.4e-6), 0.15, 0.05);

/** Reference and band grids are coarser than the acquisition and follow Start. */
const templateTimes = Array.from({ length: 401 }, (_, i) => i * 0.25e-6 - 10e-6);

function template(shape: (t: number) => number, offset: number, start: number) {
  return templateTimes
    .map((t) => ({ x: start + t, y: offset + shape(t) }))
    .filter((p) => p.x >= 0 && p.x <= span);
}

function band(reference: readonly LinkedChartSample[], relative: number, floor: number) {
  return reference.map((p): LinkedChartBandSample => ({
    x: p.x,
    lower: (p.y ?? 0) - Math.max(floor, Math.abs(p.y ?? 0) * relative),
    upper: (p.y ?? 0) + Math.max(floor, Math.abs(p.y ?? 0) * relative),
  }));
}

const volts = (value: number) => String(Number(value.toFixed(3)));

/** The capture's channels, with references and acceptance bands placed from Start. */
export function overlayChannels(start: number, withProbe: boolean): LinkedChartChannel[] {
  const vRef = template(voltageShape, 0.2, start);
  const iRef = template(currentShape, 0.05, start);
  const channels: LinkedChartChannel[] = [
    {
      id: 'voltage',
      label: 'Voltage',
      unit: 'V',
      yAxis: 'volts',
      yRange: [-1, 6],
      formatY: volts,
      samples: voltageSamples,
      reference: vRef,
      band: band(vRef, 0.08, 0.25),
      baseline: 0.2,
    },
    {
      id: 'current',
      label: 'Current',
      unit: 'A',
      yRange: [-1.5, 2],
      formatY: volts,
      samples: currentSamples,
      reference: iRef,
      band: band(iRef, 0.1, 0.12),
      baseline: 0.05,
    },
  ];
  if (withProbe)
    channels.splice(1, 0, {
      id: 'probe',
      label: 'Probe 2',
      unit: 'V',
      yAxis: 'volts',
      yRange: [-1, 6],
      formatY: volts,
      samples: probeSamples,
      baseline: 0.15,
    });
  return channels;
}

export const overlayXUnits = { s: 1, ms: 1e-3, µs: 1e-6, μs: 1e-6, us: 1e-6, ns: 1e-9 };
export const microseconds = (x: number) => (x * 1e6).toFixed(3) + ' µs';
export const overlayRange = [0, span] as const;

export const initialCursors: readonly LinkedChartCursor[] = [
  { id: 'start', label: 'Start', value: onset, isPermanent: true },
  { id: 'A', value: 20e-6 },
  { id: 'B', value: 45e-6 },
];

/** A row of the host's own readings table. */
export interface OverlayRow {
  id: string;
  label: string;
  /** Right-aligned beside the label. */
  limits?: string;
  /** A paired reading per channel, or one reading across all channels. */
  byChannel?: ReadonlyMap<Key, Reading>;
  merged?: Reading;
  verdicts?: ReadonlyMap<Key | 'all', 'pass' | 'fail'>;
  highlights: readonly LinkedChartHighlight[];
}

export interface Reading {
  value: string;
  at?: string;
}

const units = new Map<string, string>([
  ['voltage', 'V'],
  ['probe', 'V'],
  ['current', 'A'],
]);
const reading = (value: number, channelId: Key) =>
  value.toFixed(3) + ' ' + units.get(String(channelId));

interface Peak {
  x: number;
  y: number;
}

function findPeak(samples: readonly LinkedChartSample[], from: number): Peak | undefined {
  let peak: Peak | undefined;
  for (const { x, y } of samples)
    if (x >= from && y !== null && (!peak || y > peak.y)) peak = { x, y };
  return peak;
}

function findCrossing(samples: readonly LinkedChartSample[], from: number, level: number) {
  let previous: LinkedChartSample | undefined;
  for (const p of samples) {
    if (p.x < from || p.y === null) continue;
    if (previous?.y !== null && previous?.y !== undefined && previous.y < level && p.y >= level)
      return previous.x + ((level - previous.y) / (p.y - previous.y)) * (p.x - previous.x);
    previous = p;
  }
  return undefined;
}

const peakLimits = new Map<string, { low: number; high: number }>([
  ['voltage', { low: 4.4, high: 5.2 }],
  ['probe', { low: 4.4, high: 5.2 }],
  ['current', { low: 1.2, high: 1.6 }],
]);

function cursorRow(channels: readonly LinkedChartChannel[], cursor: LinkedChartCursor): OverlayRow {
  const values = channels.flatMap((c) => {
    const sample = sampleLinkedChannel(c, cursor.value);
    return sample?.y === null || sample?.y === undefined ? [] : [{ channel: c, y: sample.y }];
  });
  return {
    id: 'cursor:' + String(cursor.id),
    label: cursor.label ?? String(cursor.id),
    byChannel: new Map(
      values.map(({ channel, y }) => [
        channel.id,
        { value: reading(y, channel.id), at: microseconds(cursor.value) },
      ]),
    ),
    highlights: values.map(({ channel, y }) => ({
      type: 'sample',
      channelId: channel.id,
      x: cursor.value,
      y,
    })),
  };
}

const verdict = (id: Key, value: number) => {
  const limit = peakLimits.get(String(id));
  return limit && value >= limit.low && value <= limit.high ? 'pass' : 'fail';
};

function peakRows(channels: readonly LinkedChartChannel[], start: number): OverlayRow[] {
  const peaks = channels.flatMap((c) => {
    const peak = findPeak(c.samples, start);
    return peak ? [{ channel: c, peak }] : [];
  });
  const half = peaks.flatMap(({ channel, peak }) => {
    const base = channel.baseline ?? 0;
    const level = base + (peak.y - base) / 2;
    const x = findCrossing(channel.samples, start, level);
    return x === undefined ? [] : [{ channel, x, y: level }];
  });
  return [
    {
      id: 'peak',
      label: 'Peak',
      limits: '4.4–5.2 V · 1.2–1.6 A',
      byChannel: new Map(
        peaks.map(({ channel, peak }) => [
          channel.id,
          { value: reading(peak.y, channel.id), at: microseconds(peak.x - start) },
        ]),
      ),
      verdicts: new Map(
        peaks.map(({ channel, peak }) => [channel.id, verdict(channel.id, peak.y)]),
      ),
      highlights: peaks.map(({ channel, peak }) => ({
        type: 'sample',
        channelId: channel.id,
        ...peak,
      })),
    },
    {
      id: 'half',
      label: 'Half amplitude',
      byChannel: new Map(
        half.map(({ channel, x, y }) => [
          channel.id,
          { value: reading(y, channel.id), at: microseconds(x - start) },
        ]),
      ),
      highlights: half.map(({ channel, x, y }) => ({
        type: 'sample',
        channelId: channel.id,
        x,
        y,
      })),
    },
  ];
}

function powerRow(channels: readonly LinkedChartChannel[], start: number): OverlayRow[] {
  const [v, i] = ['voltage', 'current'].map((id) => channels.find((c) => c.id === id));
  if (!v || !i) return [];
  let best: Peak | undefined;
  v.samples.forEach((p, index) => {
    const current = i.samples[index]?.y;
    if (p.x < start || p.y === null || current === null || current === undefined) return;
    if (!best || p.y * current > best.y) best = { x: p.x, y: p.y * current };
  });
  if (!best) return [];
  return [
    {
      id: 'power',
      label: 'Peak power',
      limits: '≤ 8 W',
      merged: { value: best.y.toFixed(3) + ' W', at: microseconds(best.x - start) },
      verdicts: new Map([['all', best.y <= 8 ? 'pass' : 'fail']]),
      highlights: [{ type: 'interval', from: best.x - 0.5e-6, to: best.x + 0.5e-6 }],
    },
  ];
}

/** Rows in the host's order: the cursors with Start first, then results timed from Start. */
export function overlayRows(
  channels: readonly LinkedChartChannel[],
  cursors: readonly LinkedChartCursor[],
): OverlayRow[] {
  const start = cursors.find((c) => c.id === 'start')?.value ?? 0;
  return [
    ...cursors.map((cursor) => cursorRow(channels, cursor)),
    ...peakRows(channels, start),
    ...powerRow(channels, start),
  ];
}
