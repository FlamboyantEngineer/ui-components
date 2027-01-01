// State channels of a linked line chart: named states held from one sample to the next, drawn as
// steps or bus-style segments, and buses whose samples are values (specs/CHART.md, UIC-CHART-18).

import type { Key, Tone } from '../../core/props.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';

/** One named state of a state channel, such as `ON`, `Idle` or `Hi-Z`. */
export interface LinkedChartState {
  label: string;
  /** Draws the state in a tone, published as `data-tone`, instead of its channel's color. */
  tone?: Tone | undefined;
  /** A floating state (high impedance): dashed halfway up as steps, a middle line as segments. */
  isFloating?: boolean | undefined;
}

/** `steps` draws a level per state; `segments` one band of labelled runs, as a bus does. */
export type LinkedChartStateStyle = 'steps' | 'segments';

/** How a bus writes its values: `0xA5`, `165` or `0b1010_0101`. */
export type LinkedChartRadix = 'hex' | 'dec' | 'bin';

export const radixes: readonly LinkedChartRadix[] = ['hex', 'dec', 'bin'];

/** A bus channel: its samples carry values `bits` wide, its states name its marks. */
export interface LinkedChartBus {
  bits: number;
  /** The radix its values are written in, controlled. The reader changes it from the axis menu. */
  radix?: LinkedChartRadix | undefined;
  /** The radix it starts in: hexadecimal by default. */
  defaultRadix?: LinkedChartRadix | undefined;
  onRadixChange?: ((radix: LinkedChartRadix) => void) | undefined;
}

export type LinkedChartClockEdge = 'rising' | 'falling' | 'both';

export type LinkedChartSampleShape =
  'circle' | 'square' | 'diamond' | 'triangle' | 'cross' | 'tick';

/** Where a channel is read: at each `edge` of the channel keyed `clock`, `delay` later in x. */
export interface LinkedChartSampling {
  clock: Key;
  /** `rising` by default. */
  edge?: LinkedChartClockEdge | undefined;
  /** Source x units after the edge; negative is earlier. 0 by default. */
  delay?: number | undefined;
  /** The points' shape, a circle by default. */
  shape?: LinkedChartSampleShape | undefined;
  /** The points' tone; by default they take the sampled state's. */
  tone?: Tone | undefined;
}

/** What the chart reads from a channel's `states`, `stateStyle` and `bus`. */
export interface StateModel {
  states: readonly LinkedChartState[];
  style: LinkedChartStateStyle;
  /** The level each state draws at as steps: solid states 0, 1, 2… in order, floating between. */
  levels: readonly number[];
  /** Halfway between the lowest and the highest solid level, which a clock's edges cross. */
  middle: number;
  /** The y axis's full range. */
  home: ScaleInterval;
  /** A bus's width in bits. */
  bits: number | undefined;
}

/** Floating states sit halfway up; with an odd number of solid levels, half a level above one. */
function findLevels(states: readonly LinkedChartState[]) {
  const solid = states.filter((state) => !state.isFloating).length;
  const top = Math.max(0, solid - 1);
  const floating = solid > 1 && solid % 2 === 1 ? top / 2 + 0.5 : top / 2;
  let next = 0;
  const levels = states.map((state) => (state.isFloating ? floating : next++));
  return { levels, top, middle: top / 2 };
}

/** The state model of a channel that names states or is a bus, else `undefined`. */
export function readStateModel(channel: {
  states?: readonly LinkedChartState[] | undefined;
  stateStyle?: LinkedChartStateStyle | undefined;
  bus?: LinkedChartBus | undefined;
}): StateModel | undefined {
  const { bus } = channel;
  if (!channel.states && !bus) return undefined;
  const states = channel.states ?? [];
  const style = bus ? 'segments' : (channel.stateStyle ?? 'steps');
  const { levels, top, middle } = findLevels(states);
  const bits = bus ? Math.min(64, Math.max(1, Math.round(bus.bits) || 1)) : undefined;
  const home: ScaleInterval = style === 'segments' ? [0, 1] : [-0.5, top + 0.5];
  return { states, style, levels, middle, home, bits };
}

/** The state a sample's `y` names, or `undefined` for a gap or an index past the list. */
export function stateAt(model: StateModel, y: number | null): number | undefined {
  return y !== null && Number.isInteger(y) && y >= 0 && y < model.states.length ? y : undefined;
}

/** Where a state draws: its level as steps, the band's middle as segments. */
export function stateY(model: StateModel, state: number): number {
  return model.style === 'segments' ? 0.5 : (model.levels[state] ?? Number.NaN);
}

/** A solid state's level, however the channel draws; `undefined` for a floating one. */
export function solidLevel(model: StateModel, state: number | undefined): number | undefined {
  if (state === undefined) return undefined;
  return model.states[state]?.isFloating ? undefined : model.levels[state];
}

export function isFloatingState(model: StateModel, state: number | undefined): boolean {
  return state !== undefined && Boolean(model.states[state]?.isFloating);
}

/** `0x`, `0b` and the digits of `value` masked to `bits`, as a bus writes it in `radix`. */
export function writeBusValue(
  value: number | bigint,
  { bits, radix }: { bits: number; radix: LinkedChartRadix },
): string {
  const whole = typeof value === 'bigint' ? value : BigInt(Math.trunc(value));
  const masked = BigInt.asUintN(bits, whole);
  if (radix === 'dec') return masked.toString(10);
  if (radix === 'hex')
    return (
      '0x' +
      masked
        .toString(16)
        .toUpperCase()
        .padStart(Math.ceil(bits / 4), '0')
    );
  const digits = masked.toString(2).padStart(bits, '0');
  // Groups of four from the right, as `0b1010_0101`.
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= 4)
    groups.unshift(digits.slice(Math.max(0, end - 4), end));
  return '0b' + groups.join('_');
}

/** A held sample's text: its state's name, or a bus value in `radix`. */
export function writeStateSample(
  model: StateModel,
  sample: { state?: number | undefined; value?: number | bigint | undefined },
  radix: LinkedChartRadix,
): string | null {
  if (sample.state !== undefined) return model.states[sample.state]?.label ?? null;
  if (sample.value !== undefined && model.bits !== undefined)
    return writeBusValue(sample.value, { bits: model.bits, radix });
  return null;
}

/** The levels in `domain`, each named by its states, for a steps axis's ticks. */
export function stateTicks(model: StateModel, domain: ScaleInterval) {
  if (model.style === 'segments') return [];
  const names = new Map<number, string[]>();
  model.levels.forEach((level, state) => {
    const label = model.states[state]?.label;
    if (label === undefined || level < domain[0] || level > domain[1]) return;
    names.set(level, [...(names.get(level) ?? []), label]);
  });
  return [...names]
    .sort(([a], [b]) => a - b)
    .map(([value, labels]) => ({ value, label: labels.join(' / ') }));
}
