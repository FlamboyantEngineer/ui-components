'use client';

import { type ReactNode, type Ref, useRef } from 'react';
import type { HookProps } from '../core/hooks.js';
import type { Orientation } from '../core/props.js';
import {
  SliderOutputContext,
  SliderStateContext,
  SliderTrackContext,
  useNumberFormatter,
  useSlider,
  useSliderState,
} from '../primitives/index.js';

/** What an adaptation reads of the slider's state and may replace in it, each thumb by its index. */
export interface AdaptableSliderState {
  readonly values: number[];
  getThumbValue: (index: number) => number;
  getThumbValueLabel: (index: number) => string;
  setThumbValue: (index: number, value: number) => void;
  /** The least and greatest value a thumb may take. */
  getThumbMinValue: (index: number) => number;
  getThumbMaxValue: (index: number) => number;
  /** Positions along the track run from 0 to 1. */
  getValuePercent: (value: number) => number;
  getPercentValue: (percent: number) => number;
  getThumbPercent: (index: number) => number;
  setThumbPercent: (index: number, percent: number) => void;
  incrementThumb: (index: number, stepSize?: number) => void;
  decrementThumb: (index: number, stepSize?: number) => void;
}

export interface AdaptedSliderProps<T extends number | number[]> {
  /** The slot hooks of the slider's group. */
  slot: HookProps;
  /** The members that replace the slider's own in the state the parts inside read. */
  adapt: (state: AdaptableSliderState) => Partial<AdaptableSliderState>;
  id?: string | undefined;
  /** The slider's group element. */
  ref?: Ref<HTMLDivElement> | undefined;
  'aria-label': string;
  'aria-describedby'?: string | undefined;
  'aria-details'?: string | undefined;
  value: T;
  minValue: number;
  maxValue: number;
  step: number;
  orientation?: Orientation | undefined;
  formatOptions?: Intl.NumberFormatOptions | undefined;
  isDisabled?: boolean | undefined;
  onChange: (value: T) => void;
  onChangeEnd?: ((value: T) => void) | undefined;
  /** The output, the track and its thumbs, React Aria's slider parts. */
  children: ReactNode;
}

/**
 * React Aria's slider with a changed state: its state and group, whose parts inside are React
 * Aria's own and read the adapted state, so they keep their behaviour, ARIA and render states.
 */
export function AdaptedSlider<T extends number | number[]>({
  slot,
  adapt,
  children,
  formatOptions,
  ref,
  ...props
}: AdaptedSliderProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const numberFormatter = useNumberFormatter(formatOptions);
  const own = useSliderState({ ...props, numberFormatter });
  const state = { ...own, ...adapt(own) };
  const { groupProps, trackProps, outputProps } = useSlider(props, state, trackRef);
  return (
    <SliderStateContext value={state}>
      <SliderTrackContext value={{ ...trackProps, ref: trackRef }}>
        <SliderOutputContext value={outputProps}>
          <div {...groupProps} {...slot} ref={ref}>
            {children}
          </div>
        </SliderOutputContext>
      </SliderTrackContext>
    </SliderStateContext>
  );
}
