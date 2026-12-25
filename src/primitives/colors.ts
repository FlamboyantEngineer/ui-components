'use client';

// Color fields, pickers, sliders and swatches. The color values they edit are server-safe and
// live in color-values.ts.

import { type ComponentProps, createElement, type ReactElement } from 'react';
import { ColorArea as AriaColorArea, ColorWheel as AriaColorWheel } from 'react-aria-components';
import { forwardRelease } from '../utils/forward-release.js';
import { useMergedRefs } from '../utils/use-merged-refs.js';

export {
  ColorField,
  ColorPicker,
  ColorPickerStateContext,
  ColorSlider,
  ColorSwatch,
  ColorSwatchPickerContext,
  ColorThumb,
  ColorWheelTrack,
} from 'react-aria-components';

/** React Aria's `ColorArea`, whose press also ends in a frame or popup window (UIC-PORTAL-1.7). */
export function ColorArea({ ref, ...props }: ComponentProps<typeof AriaColorArea>): ReactElement {
  return createElement(AriaColorArea, { ...props, ref: useMergedRefs(forwardRelease, ref) });
}

/** React Aria's `ColorWheel`, whose press also ends in a frame or popup window (UIC-PORTAL-1.7). */
export function ColorWheel({ ref, ...props }: ComponentProps<typeof AriaColorWheel>): ReactElement {
  return createElement(AriaColorWheel, { ...props, ref: useMergedRefs(forwardRelease, ref) });
}
