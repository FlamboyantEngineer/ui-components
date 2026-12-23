'use client';

import { type ReactNode, useRef } from 'react';
import type { HookProps } from '../core/hooks.js';
import type { Orientation } from '../core/props.js';
import {
  SliderOutputContext,
  type SliderState,
  SliderStateContext,
  SliderTrackContext,
  useNumberFormatter,
  useSlider,
  useSliderState,
} from '../primitives/index.js';

export interface AdaptedSliderProps<T extends number | number[]> {
  /** The slot hooks of the slider's group. */
  slot: HookProps;
  /** The state the parts inside read, made from React Aria's. */
  adapt: (state: SliderState) => SliderState;
  id?: string | undefined;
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
  ...props
}: AdaptedSliderProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const numberFormatter = useNumberFormatter(formatOptions);
  const state = adapt(useSliderState({ ...props, numberFormatter }));
  const { groupProps, trackProps, outputProps } = useSlider(props, state, trackRef);
  return (
    <SliderStateContext value={state}>
      <SliderTrackContext value={{ ...trackProps, ref: trackRef }}>
        <SliderOutputContext value={outputProps}>
          <div {...groupProps} {...slot}>
            {children}
          </div>
        </SliderOutputContext>
      </SliderTrackContext>
    </SliderStateContext>
  );
}
