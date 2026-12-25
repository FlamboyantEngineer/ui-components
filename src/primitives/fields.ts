'use client';

// Inputs, text, number and search fields, choices, sliders, selects, comboboxes and forms.

import { type ComponentProps, createElement, type ReactElement } from 'react';
import { SliderTrack as AriaSliderTrack } from 'react-aria-components';
import { forwardRelease } from '../utils/forward-release.js';
import { useMergedRefs } from '../utils/use-merged-refs.js';

export { useSelect, useSlider } from 'react-aria';
export {
  Checkbox,
  CheckboxContext,
  CheckboxFieldContext,
  CheckboxGroup,
  CheckboxGroupStateContext,
  ComboBox,
  ComboBoxStateContext,
  FieldErrorContext,
  FormContext,
  FormValidationContext,
  Input,
  NumberField,
  Radio,
  RadioButton,
  RadioField,
  RadioGroup,
  SearchField,
  Select,
  SelectContext,
  SelectStateContext,
  SelectValue,
  SelectValueContext,
  Slider,
  SliderFill,
  SliderOutput,
  SliderOutputContext,
  SliderStateContext,
  SliderThumb,
  SliderTrackContext,
  Switch,
  TextArea,
  TextField,
} from 'react-aria-components';
export { useSelectState, useSliderState } from 'react-stately';

/** React Aria's `SliderTrack`, whose press also ends in a frame or popup window (UIC-PORTAL-1.7). */
export function SliderTrack({
  ref,
  ...props
}: ComponentProps<typeof AriaSliderTrack>): ReactElement {
  return createElement(AriaSliderTrack, { ...props, ref: useMergedRefs(forwardRelease, ref) });
}
