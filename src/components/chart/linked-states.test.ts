import { describe, expect, it } from 'vitest';
import { createLinearScale } from '../../utils/linear-scale.js';
import { findClockEdges } from './clock-edges.js';
import { readStateModel, stateTicks, writeBusValue, writeStateSample } from './linked-states.js';
import { orderChannel } from './ordered-channel.js';
import { drawSegments, drawSteps, findStateRuns } from './state-runs.js';

const bits = [{ label: '0' }, { label: '1' }];
const enable = [{ label: 'OFF' }, { label: 'ON' }, { label: 'Hi-Z', isFloating: true }];

describe('state channels', () => {
  it('UIC-CHART-18.2 stacks solid states in order and puts floating ones between them', () => {
    const two = readStateModel({ states: enable });
    expect(two?.levels).toEqual([0, 1, 0.5]);
    expect(two?.home).toEqual([-0.5, 1.5]);
    const three = readStateModel({
      states: [
        { label: 'Idle' },
        { label: 'Z', isFloating: true },
        { label: 'Run' },
        { label: 'Fault' },
      ],
    });
    expect(three?.levels).toEqual([0, 1.5, 1, 2]);
    expect(readStateModel({ states: bits, stateStyle: 'segments' })?.home).toEqual([0, 1]);
    expect(readStateModel({})).toBeUndefined();
  });

  it('UIC-CHART-18.2 names the levels in view on a steps axis, none on segments', () => {
    const model = readStateModel({ states: enable });
    expect(model && stateTicks(model, [-0.5, 1.5])).toEqual([
      { value: 0, label: 'OFF' },
      { value: 0.5, label: 'Hi-Z' },
      { value: 1, label: 'ON' },
    ]);
    expect(model && stateTicks(model, [0.6, 1.5])).toEqual([{ value: 1, label: 'ON' }]);
    const segments = readStateModel({ states: enable, stateStyle: 'segments' });
    expect(segments && stateTicks(segments, [0, 1])).toEqual([]);
  });

  it('UIC-CHART-18.5 writes bus values masked and padded to the width in each radix', () => {
    const byte = { bits: 8 };
    expect(writeBusValue(0xa5, { ...byte, radix: 'hex' })).toBe('0xA5');
    expect(writeBusValue(0x5, { ...byte, radix: 'hex' })).toBe('0x05');
    expect(writeBusValue(0xa5, { ...byte, radix: 'dec' })).toBe('165');
    expect(writeBusValue(0xa5, { ...byte, radix: 'bin' })).toBe('0b1010_0101');
    expect(writeBusValue(0x1_a5, { ...byte, radix: 'hex' })).toBe('0xA5');
    expect(writeBusValue(5, { bits: 3, radix: 'bin' })).toBe('0b101');
    expect(writeBusValue(2n ** 63n + 1n, { bits: 64, radix: 'dec' })).toBe('9223372036854775809');
    const bus = readStateModel({ states: [{ label: 'ACK' }], bus: { bits: 12 } });
    expect(bus?.style).toBe('segments');
    expect(bus && writeStateSample(bus, { value: 0xa_bc }, 'hex')).toBe('0xABC');
    expect(bus && writeStateSample(bus, { state: 0 }, 'hex')).toBe('ACK');
  });

  it('UIC-CHART-18.1 reads a sample past the states as a gap and keeps bus values', () => {
    const ordered = orderChannel({
      id: 'b',
      label: 'Bus',
      states: [{ label: 'Start' }],
      bus: { bits: 8 },
      samples: [
        { x: 0, y: 0 },
        { x: 1, y: null, value: 0x42 },
        { x: 2, y: 7 },
      ],
    });
    expect(ordered.samples).toEqual([
      { x: 0, y: 0.5, state: 0 },
      { x: 1, y: 0.5, value: 0x42 },
      { x: 2, y: null },
    ]);
    expect(ordered.domain).toEqual([0, 1]);
  });
});

describe('state runs', () => {
  const model = readStateModel({ states: enable });
  const x = createLinearScale({ domain: [0, 10], range: [0, 100] });
  const y = createLinearScale({ domain: [-0.5, 1.5], range: [40, 0] });

  it('UIC-CHART-18.4 merges a state repeated and holds the last one to the newest sample', () => {
    const runs = findStateRuns(
      [
        { x: 0, y: 0, state: 0 },
        { x: 2, y: 0, state: 0 },
        { x: 4, y: 1, state: 1 },
      ],
      x,
      9,
    );
    expect(runs).toEqual([
      { from: 0, to: 40, state: 0, value: undefined },
      { from: 40, to: 90, state: 1, value: undefined },
    ]);
  });

  it('UIC-CHART-18.2 draws dense steps as one edge a pixel column', () => {
    const samples = Array.from({ length: 10_000 }, (_, i) => ({
      x: i / 1000,
      y: i % 2,
      state: i % 2,
    }));
    const runs = findStateRuns(samples, x, undefined);
    const drawn = model && drawSteps(runs, model, y);
    expect(drawn?.levels).toEqual([]);
    const edges = drawn?.edges.match(/M/g) ?? [];
    expect(edges.length).toBeGreaterThanOrEqual(99);
    expect(edges.length).toBeLessThanOrEqual(101);
  });

  it('UIC-CHART-18.5 draws a dense bus as one line a pixel column', () => {
    const bus = readStateModel({ bus: { bits: 8 } });
    const samples = Array.from({ length: 100_000 }, (_, i) => ({
      x: i / 10_000,
      y: 0.5,
      value: i,
    }));
    const runs = findStateRuns(samples, x, undefined);
    const drawn =
      bus && drawSegments(runs, bus, createLinearScale({ domain: [0, 1], range: [40, 0] }));
    expect(drawn?.shapes).toEqual([]);
    const lines = drawn?.lines[0]?.d.match(/M/g) ?? [];
    expect(lines.length).toBeGreaterThanOrEqual(99);
    expect(lines.length).toBeLessThanOrEqual(101);
  });
});

describe('clock edges', () => {
  const clock = {
    samples: [0, 1, 0, 1, 0].map((state, i) => ({ x: i, y: state, state })),
    states: readStateModel({ states: bits }),
    domain: [-0.5, 1.5] as const,
  };

  it('UIC-CHART-18.6 finds a state clock’s rising, falling or both edges at its samples', () => {
    expect(findClockEdges(clock, 'rising', [0, 4])).toEqual([1, 3]);
    expect(findClockEdges(clock, 'falling', [0, 4])).toEqual([2, 4]);
    expect(findClockEdges(clock, 'both', [1.5, 3.5])).toEqual([2, 3]);
  });

  it('UIC-CHART-18.6 interpolates an amplitude clock through its middle, or takes a sample on it', () => {
    const wave = {
      samples: [
        { x: 0, y: 0 },
        { x: 1, y: 4 },
        { x: 2, y: 2 },
        { x: 3, y: 0 },
      ],
      states: undefined,
      domain: [0, 4] as const,
    };
    expect(findClockEdges(wave, 'rising', [0, 3])).toEqual([0.5]);
    expect(findClockEdges(wave, 'falling', [0, 3])).toEqual([2]);
  });
});
