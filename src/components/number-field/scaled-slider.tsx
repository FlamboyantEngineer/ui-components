'use client';

import type { SliderState } from '../../primitives/index.js';
import { AdaptedSlider, type AdaptedSliderProps } from '../../utils/adapted-slider.js';
import { clamp } from '../../utils/clamp.js';
import { type NumberSliderScale, toTrackPercent } from './slider-scale.js';
import { type SliderGrid, snapToStep } from './slider-values.js';

// A Page key moves a thumb a tenth of the track.
const pageDistance = 0.1;

/**
 * The slider state with its track geometry in the scale's positions: the thumbs, the fill, a press
 * on the track and a drag place values by position, and the Page keys move a tenth of the track
 * (at least one step). The values, the arrow keys (one `step`) and Home and End stay the state's.
 */
function toScaledSliderState(
  state: SliderState,
  scale: NumberSliderScale,
  grid: SliderGrid,
): SliderState {
  const toPercent = (value: number) => toTrackPercent(value, scale, grid);
  const toValue = (percent: number) => snapToStep(scale.toValue(clamp(percent, 0, 1), grid), grid);
  const page = (index: number, direction: 1 | -1) => {
    const value = state.values[index] ?? grid.minValue;
    const target = toValue(toPercent(value) + direction * pageDistance);
    const atLeastStep = value + direction * grid.step;
    state.setThumbValue(
      index,
      direction > 0 ? Math.max(target, atLeastStep) : Math.min(target, atLeastStep),
    );
  };
  return {
    ...state,
    getValuePercent: toPercent,
    getThumbPercent: (index) => toPercent(state.values[index] ?? grid.minValue),
    getPercentValue: toValue,
    setThumbPercent: (index, percent) => {
      state.setThumbValue(index, toValue(percent));
    },
    incrementThumb: (index, stepSize = 1) => {
      if (stepSize > grid.step) page(index, 1);
      else state.incrementThumb(index, stepSize);
    },
    decrementThumb: (index, stepSize = 1) => {
      if (stepSize > grid.step) page(index, -1);
      else state.decrementThumb(index, stepSize);
    },
  };
}

/** The props of a slider on a scale: React Aria's slider props, in values. */
interface ScaledSliderProps<T extends number | number[]> extends Omit<
  AdaptedSliderProps<T>,
  'adapt'
> {
  scale: NumberSliderScale;
}

/**
 * React Aria's slider on a scale (UIC-NUMBER-FIELD-5.8), with the thumbs, fill, track presses and
 * drags placed by the scale's positions.
 */
export function ScaledSlider<T extends number | number[]>({
  slot,
  scale,
  ...props
}: ScaledSliderProps<T>) {
  const { orientation = 'horizontal', isDisabled } = props;
  return (
    <AdaptedSlider
      {...props}
      slot={{
        ...slot,
        'data-orientation': orientation,
        'data-disabled': isDisabled ? 'true' : undefined,
      }}
      adapt={(state) => toScaledSliderState(state, scale, props)}
    />
  );
}
