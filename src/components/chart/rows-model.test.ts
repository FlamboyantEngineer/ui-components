import { expect, it } from 'vitest';
import { createLinearScale } from '../../utils/linear-scale.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { getYAxisKey, orderChannels } from './linked-model.js';
import { fitRows, readRowHeight, rowTicks } from './rows-model.js';

const ramp: LinkedChartChannel = {
  id: 'ramp',
  label: 'Ramp',
  samples: Array.from({ length: 11 }, (_, x) => ({ x, y: x })),
};

it('UIC-CHART-15.10 reads a row height as whole pixels, 32 by default and 16 at least', () => {
  expect(readRowHeight(undefined)).toBe(32);
  expect(readRowHeight(Number.NaN)).toBe(32);
  expect(readRowHeight(4)).toBe(16);
  expect(readRowHeight(40.4)).toBe(40);
});

it('UIC-CHART-15.10 fits an amplitude row to its samples in view, a tenth wider each way', () => {
  const homes = fitRows(orderChannels([ramp]), [2, 4]);
  const [low = 0, high = 0] = homes.get(getYAxisKey(ramp, 'rows')) ?? [];
  // The samples beside the view count too, as the trace reaches them: 1 to 5, padded by 0.4.
  expect(low).toBeCloseTo(0.6);
  expect(high).toBeCloseTo(5.4);
});

it('UIC-CHART-15.10 fits a logarithmic row by decades of its positive values', () => {
  const decades: LinkedChartChannel = {
    id: 'log',
    label: 'Log',
    yScale: 'log',
    samples: [
      { x: 0, y: -1 },
      { x: 1, y: 1 },
      { x: 2, y: 1000 },
    ],
  };
  const [low = 0, high = 0] =
    fitRows(orderChannels([decades]), [0, 2]).get(getYAxisKey(decades, 'rows')) ?? [];
  expect(Math.log10(low)).toBeCloseTo(-0.3);
  expect(Math.log10(high)).toBeCloseTo(3.3);
});

it('UIC-CHART-15.10 leaves a fixed range, a state row and a flat row’s sign to their own', () => {
  const fixed = { ...ramp, id: 'fixed', yRange: [0, 100] as const };
  const states: LinkedChartChannel = { ...ramp, id: 'states', states: [{ label: 'A' }] };
  const flat: LinkedChartChannel = { id: 'flat', label: 'Flat', samples: [{ x: 0, y: 5 }] };
  const homes = fitRows(orderChannels([fixed, states, flat]), [0, 10]);
  expect([...homes.keys()]).toEqual([getYAxisKey(flat, 'rows')]);
  expect(homes.get(getYAxisKey(flat, 'rows'))).toEqual([4.5, 5.5]);
});

it('UIC-CHART-15.10 labels a row’s first and last nice tick, or its ends when fewer fit', () => {
  const wide = createLinearScale({ domain: [-0.5, 10.5], range: [32, 0], tickCount: 4 });
  expect(rowTicks(wide, {}).map((t) => t.label)).toEqual(['0', '10']);
  const narrow = createLinearScale({ domain: [1.23456, 1.23458], range: [32, 0], tickCount: 1 });
  const ends = rowTicks(narrow, { locale: 'en' });
  expect(ends.map((t) => t.label)).toEqual(['1.23456', '1.23458']);
  expect(ends.map((t) => t.position)).toEqual([32, 0]);
});
