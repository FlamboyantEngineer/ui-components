'use client';

// A progress bar the reader moves, as the timeline of a player (UIC-SEEK-BAR-1).

import { useId } from 'react';
import type { BaseProps, RefProps, Size } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { SliderFill, SliderThumb, SliderTrack } from '../../primitives/index.js';
import { type AdaptableSliderState, AdaptedSlider } from '../../utils/adapted-slider.js';
import { seekBarHooks as hooks } from './seek-bar-hooks.js';

export type SeekBarSize = Extract<Size, 'sm' | 'md' | 'lg'>;

export interface SeekBarProps extends BaseProps, RefProps<HTMLDivElement> {
  /** Names the bar, such as "Playback position". */
  label: string;
  /** The position: a number between the bounds, or with `stepCount` the step from 0. */
  value: number;
  /** Each position the reader moves to, while they move it. */
  onChange: (value: number) => void;
  /** The position where a drag or a key press ended. */
  onChangeEnd?: ((value: number) => void) | undefined;
  /** The start of the range. Defaults to 0. Ignored with `stepCount`. */
  minValue?: number | undefined;
  /** The end of the range. Defaults to 100. Ignored with `stepCount`. */
  maxValue?: number | undefined;
  /** The grid the position moves on, and how far an arrow key moves it. Defaults to 1. Ignored with `stepCount`. */
  step?: number | undefined;
  /** The bar picks one of this many steps, from 0, instead of a place in a range. */
  stepCount?: number | undefined;
  /** The position as words, read aloud and shown with `showValue`; a percentage or `3 of 10` by default. */
  formatPosition?: ((value: number) => string) | undefined;
  /** Shows the label above the bar. Defaults to true; a hidden label still names it. */
  showLabel?: boolean | undefined;
  /** Shows the position's words beside the label. Defaults to false. */
  showValue?: boolean | undefined;
  /** Defaults to `md`. */
  size?: SeekBarSize | undefined;
  isDisabled?: boolean | undefined;
}

interface SeekRange {
  minValue: number;
  maxValue: number;
  step: number;
}

/** The range a seek bar moves in: its steps, or its bounds with a hundredth of them as the step. */
export function seekRange(
  props: Pick<SeekBarProps, 'minValue' | 'maxValue' | 'step' | 'stepCount'>,
): SeekRange {
  if (props.stepCount !== undefined) {
    const count = Math.max(1, Math.floor(Number.isFinite(props.stepCount) ? props.stepCount : 1));
    return { minValue: 0, maxValue: Math.max(count - 1, 0), step: 1 };
  }
  const minValue = props.minValue ?? 0;
  const maxValue = Math.max(props.maxValue ?? 100, minValue);
  const step = props.step !== undefined && props.step > 0 ? props.step : 1;
  return { minValue, maxValue, step };
}

/**
 * A seek bar (UIC-SEEK-BAR-1): a slider drawn as a progress bar whose thumb the reader drags or
 * moves with the keys, bound to a place in a range or to one of `stepCount` steps. A click puts
 * the position under the pointer. A bar with one place takes no press or focus.
 */
export function SeekBar(props: SeekBarProps) {
  const {
    label,
    value,
    onChange,
    onChangeEnd,
    stepCount,
    formatPosition,
    showLabel = true,
    showValue = false,
    size = 'md',
    isDisabled = false,
    className,
    id,
    ref,
  } = props;
  const strings = useText(commonStrings);
  const labelId = useId();
  const range = seekRange(props);
  const isStill = isDisabled || range.maxValue <= range.minValue;
  const shown = Number.isFinite(value)
    ? Math.min(range.maxValue, Math.max(range.minValue, value))
    : range.minValue;
  const words = (position: number) => {
    if (formatPosition) return formatPosition(position);
    if (stepCount !== undefined) {
      return strings.stepOfTotal(position + 1, range.maxValue + 1);
    }
    const span = range.maxValue - range.minValue;
    const share = span > 0 ? (position - range.minValue) / span : 0;
    return new Intl.NumberFormat(undefined, { style: 'percent' }).format(share);
  };
  const named = (state: AdaptableSliderState): Partial<AdaptableSliderState> => ({
    getThumbValueLabel: (index) => words(state.getThumbValue(index)),
  });
  return (
    <AdaptedSlider
      slot={hooks.root({ className, props, data: { size, disabled: isStill } })}
      adapt={named}
      id={id}
      ref={ref}
      aria-label={label}
      value={shown}
      minValue={range.minValue}
      maxValue={range.maxValue}
      step={range.step}
      isDisabled={isStill}
      onChange={(next) => {
        if (next !== value) onChange(next);
      }}
      onChangeEnd={onChangeEnd}
    >
      {showLabel || showValue ? (
        <div {...hooks.slot('header')} aria-hidden="true">
          {showLabel ? (
            <span {...hooks.slot('label')} id={labelId}>
              {label}
            </span>
          ) : null}
          {showValue ? <span {...hooks.slot('value')}>{words(shown)}</span> : null}
        </div>
      ) : null}
      <SliderTrack {...hooks.slot('track')}>
        <SliderFill {...hooks.slot('fill')} />
        <SliderThumb {...hooks.slot('thumb')} />
      </SliderTrack>
    </AdaptedSlider>
  );
}
