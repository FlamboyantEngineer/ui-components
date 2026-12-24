import { describe, expect, it, vi } from 'vitest';
import { createLinearScale } from '../../utils/linear-scale.js';
import { requireDefined } from '../../utils/require-defined.js';
import { drawBand, type LinkedChartChannel } from './linked-channel.js';
import {
  drawChannel,
  getCaptureDomain,
  getYAxisKey,
  orderChannels,
  prepareChannels,
  readCursors,
} from './linked-model.js';
import { createNumericAxis } from './numeric-axis.js';

function prepareChannel(channel: LinkedChartChannel, height: number) {
  return requireDefined(
    prepareChannels(orderChannels([channel]), { height, layout: 'stacked' }).channels[0],
  );
}

const samples = Array.from({ length: 20_000 }, (_, x) => ({
  x: x * 1e-11,
  y: x === 8500 ? 4 : x === 8501 ? -3 : x === 9000 ? null : 0,
  lower: -1,
  upper: 1,
}));
const channel = { id: 'v', label: 'Voltage', threshold: 1, samples };
const prepare = prepareChannel(channel, 180);
const axis = createNumericAxis({ kind: 'linear', domain: [0, 19_999e-11], range: [0, 200] });

describe('linked measurements', () => {
  it('UIC-CHART-15.1 UIC-CHART-15.2 preserves same-pixel extremes in source order and breaks at missing samples', () => {
    const lane = drawChannel(prepare, axis);
    expect(lane.line.displayed.length).toBeLessThan(810);
    expect(lane.line.displayed.filter((p) => p.y === 4 || p.y === -3)).toEqual(
      samples.slice(8500, 8502),
    );
    expect(lane.line.path.match(/M/g)).toHaveLength(2);
    expect(lane.band).toContain('Z');
    expect(lane.measurements).toMatchObject({
      min: samples[8501]?.x,
      max: samples[8500]?.x,
      peakToPeak: 7,
      outside: samples[8500]?.x,
    });
    const zoom = createNumericAxis({
      kind: 'linear',
      domain: [8495e-11, 8510e-11],
      range: [0, 200],
    });
    const detailed = drawChannel(prepare, zoom);
    const readout = readCursors([detailed], [8498e-11, 8501e-11]);
    expect(readout.channels[0]?.samples[0]).toBe(samples[8498]);
    expect(readout.channels[0]?.samples[1]).toBe(samples[8501]);
    expect(readout.channels[0]?.deltaY).toBe(-3);
    expect(readout.deltaX).toBeCloseTo(3e-11, 20);
  });
  it('UIC-CHART-15.3 interpolates threshold crossings on raw adjacent samples and excludes missing runs', () => {
    const data = {
      ...channel,
      samples: [
        { x: 0, y: 0 },
        { x: 1, y: null },
        { x: 2, y: 2 },
        { x: 3, y: 0 },
        { x: 4, y: 2 },
      ],
    };
    const x = createNumericAxis({ kind: 'linear', domain: [0, 4], range: [0, 200] });
    expect(drawChannel(prepareChannel(data, 120), x).measurements).toMatchObject({
      rising: 3.5,
      falling: 2.5,
      outside: undefined,
    });
  });
  it('UIC-CHART-15.2 interpolates amplitudes along a logarithmic x axis', () => {
    const data = {
      ...channel,
      samples: [
        { x: 1, y: 5 },
        { x: 10, y: 2 },
      ],
    };
    const x = createNumericAxis({ kind: 'log', domain: [1, 10], range: [0, 200] });
    const result = readCursors([drawChannel(prepareChannel(data, 120), x)], [2, 4]);
    for (const reading of result.channels[0]?.samples ?? []) {
      expect(reading?.interpolated).toBe(true);
      expect(reading?.y).toBeCloseTo(5 - 3 * Math.log10(reading?.x ?? Number.NaN), 12);
    }
  });
});

it('UIC-CHART-15.1 finds the first sample outside a separately sampled band and fits its extent', () => {
  const banded: LinkedChartChannel = {
    id: 'b',
    label: 'Banded',
    samples: [
      { x: 0, y: 1 },
      { x: 1, y: 2 },
      { x: 2, y: 4.5 },
      { x: 3, y: 2 },
    ],
    band: [
      { x: 0, lower: 0, upper: 2 },
      { x: 4, lower: 0, upper: 6 },
    ],
    baseline: -2,
  };
  const x = createNumericAxis({ kind: 'linear', domain: [0, 3], range: [0, 300] });
  const lane = drawChannel(prepareChannel(banded, 120), x);
  expect(lane.measurements.outside).toBe(2);
  expect(lane.y.domain).toEqual([-2, 6]);
  expect(lane.band).toMatch(/Z$/);
  expect(lane.baseline).toBe(-2);
});

it('UIC-CHART-15.7 builds y axes for new ranges without reading the samples again', () => {
  let reads = 0;
  const counted = Array.from({ length: 1000 }, (_, x) => ({
    get x() {
      reads += 1;
      return x;
    },
    y: x % 7,
  }));
  const voltage = { id: 'v', label: 'Voltage', samples: counted };
  const ordered = orderChannels([voltage]);
  reads = 0;
  const zoomed = prepareChannels(ordered, {
    height: 180,
    layout: 'stacked',
    ranges: new Map([[getYAxisKey(voltage, 'stacked'), [1, 3]]]),
  });
  const home = prepareChannels(ordered, { height: 180, layout: 'stacked' });
  expect(reads).toBe(0);
  expect(zoomed.axes[0]?.y.domain).toEqual([1, 3]);
  expect(home.axes[0]?.home).toEqual([0, 6]);
  expect(home.channels[0]?.samples).toBe(zoomed.channels[0]?.samples);
});

it('UIC-CHART-15.5 spans every shared-axis member and keeps the first member’s format and order', () => {
  const ordered = orderChannels([
    { id: 'a', label: 'A', yAxis: 'volts', yRange: [0, 10], samples: [], formatY: (n) => `${n} V` },
    { id: 'b', label: 'B', yRange: [0, 5], samples: [] },
    { id: 'c', label: 'C', yAxis: 'volts', yRange: [-2, 12], samples: [] },
    { id: 'd', label: 'D', yAxis: 'volts', yRange: [-4, 8], samples: [] },
  ]);
  const { axes, channels } = prepareChannels(ordered, { height: 180, layout: 'overlay' });
  expect(axes.map(({ key, home }) => ({ key, home }))).toEqual([
    { key: getYAxisKey(requireDefined(ordered[0]).channel, 'overlay'), home: [-4, 12] },
    { key: getYAxisKey(requireDefined(ordered[1]).channel, 'overlay'), home: [0, 5] },
  ]);
  expect(axes[0]?.members.map(({ id }) => id)).toEqual(['a', 'c', 'd']);
  expect(axes[0]?.y.format(7)).toBe('7 V');
  expect(channels.map(({ channel }) => channel.id)).toEqual(['a', 'b', 'c', 'd']);
});

it('UIC-CHART-15.7 keeps incompatible axes independent even with the same name', () => {
  const volts = { id: 'v', label: 'Voltage', yAxis: 'reading', unit: 'V', samples: [] };
  const amps = { ...volts, id: 'a', label: 'Current', unit: 'A' };
  const ordered = orderChannels([
    { ...volts, yRange: [0, 5] },
    { ...volts, id: 'p', yRange: [0, 8] },
    { ...amps, yRange: [10, 15] },
    { ...volts, id: 'log', yScale: 'log', yRange: [10, 100] },
    { ...volts, id: 'reading', yAxis: undefined, yRange: [2, 6] },
  ]);
  const { channels } = prepareChannels(ordered, {
    height: 180,
    layout: 'overlay',
    ranges: new Map([[getYAxisKey(volts, 'overlay'), [1, 4]]]),
  });
  expect(channels.map(({ y }) => y.domain)).toEqual([
    [1, 4],
    [1, 4],
    [10, 15],
    [10, 100],
    [2, 6],
  ]);
});

it('UIC-CHART-15.1 reads and draws an unchanged channel once while another streams', () => {
  let reads = 0;
  const counted = {
    ...channel,
    id: 'still',
    samples: Array.from({ length: 1000 }, (_, x) => ({
      get x() {
        reads += 1;
        return x;
      },
      y: x % 7,
    })),
  };
  const x = createNumericAxis({ kind: 'linear', domain: [100, 200], range: [0, 300] });
  const update = (length: number) => {
    const streaming = { id: 'live', label: 'Live', samples: samples.slice(0, length) };
    const channels = [counted, streaming];
    const ordered = orderChannels(channels);
    getCaptureDomain(channels, 'linear');
    return prepareChannels(ordered, { height: 120, layout: 'stacked' }).channels.map((entry) =>
      drawChannel(entry, x),
    );
  };
  const [before] = update(10);
  reads = 0;
  const [after] = update(11);
  expect(reads).toBe(0);
  expect(after?.line).toBe(before?.line);
  expect(after?.measurements).toBe(before?.measurements);
});

it('UIC-CHART-15.1 cuts a trace that runs far past a deeply zoomed plot', () => {
  const wide = {
    id: 'wide',
    label: 'Wide',
    samples: [
      { x: 0, y: 0, lower: -1, upper: 1 },
      { x: 1, y: 10, lower: 9, upper: 11 },
    ],
    reference: [
      { x: 0, y: 0 },
      { x: 1, y: 10 },
    ],
    yRange: [4.999, 5.001] as const,
  };
  const x = createNumericAxis({ kind: 'linear', domain: [0.4999, 0.5001], range: [0, 200] });
  const lane = drawChannel(prepareChannel(wide, 120), x);
  for (const path of [lane.line.path, lane.reference, lane.band]) {
    const numbers = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
    expect(numbers.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...numbers.map(Math.abs))).toBeLessThan(300);
  }
  // The cut line still crosses the middle of the plot, where x is 0.5 and y is 5.
  const [fromX = 0, fromY = 0, toX = 0, toY = 0] = (lane.reference.match(/-?[\d.]+/g) ?? []).map(
    Number,
  );
  const [bottom, top] = lane.y.range;
  const middle = fromY + ((100 - fromX) / (toX - fromX)) * (toY - fromY);
  expect(middle).toBeCloseTo((bottom + top) / 2, 0);
});

it('UIC-CHART-15.1 draws no band for samples without bounds, and places none of them', () => {
  const y = createLinearScale({ domain: [0, 10], range: [100, 0] });
  const scale = createLinearScale({ domain: [0, 3], range: [0, 300] });
  const map = vi.fn(scale.map);
  const x = { ...scale, map };
  const bare = [0, 1, 2, 3].map((at) => ({ x: at, y: at }));
  expect(drawBand(bare, x, y)).toBe('');
  expect(map).not.toHaveBeenCalled();
  const bounded = [1, 2].map((at) => ({ x: at, y: 5, lower: 4, upper: 6 }));
  expect(drawBand([...bare, ...bounded], x, y)).toBe('M100,40 L200,40 L200,60 L100,60 Z');
});
