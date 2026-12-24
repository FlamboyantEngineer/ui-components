'use client';

import { type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react';
import type { Orientation } from '../../core/props.js';
import {
  Slider as AriaSlider,
  SliderFill,
  SliderOutput,
  SliderThumb,
  SliderTrack,
  useObjectRef,
} from '../../primitives/index.js';
import { clamp } from '../../utils/clamp.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { readSizeProp } from '../../utils/number-props.js';
import { useLatest } from '../../utils/use-latest.js';
import { warnInDevelopment } from '../../utils/warn-in-development.js';
import {
  type FieldControlProps,
  type FieldErrorSource,
  type FieldInputProps,
  type FieldState,
  isFieldValueEqual,
  toAriaControlProps,
  useFieldControl,
  useFieldFormOwner,
} from '../field/field.js';
import { numberFieldHooks } from './number-field-parts.js';
import { ScaledSlider } from './scaled-slider.js';
import {
  type NumberSliderScaleOption,
  resolveSliderScale,
  toTrackPercent,
} from './slider-scale.js';
import { normalizeSliderValue, type SliderGrid } from './slider-values.js';

/**
 * Where a slider shows its value: in an output beside the track, in a number input per thumb that
 * edits it, in a label on each thumb, or nowhere.
 */
export type NumberFieldValueLabel = 'output' | 'input' | 'thumb' | 'none';

export interface NumberFieldMark {
  /** Where the mark sits on the track. */
  value: number;
  /** Text drawn at the mark; a mark without one draws only its tick. */
  label?: ReactNode;
}

/** The track props a slider display adds, for a number or a range. */
export interface NumberTrackProps<T> {
  /** The track's axis. Defaults to `horizontal`. */
  orientation?: Orientation | undefined;
  /** Marks along the track, each with an optional label. */
  marks?: readonly NumberFieldMark[] | undefined;
  /** Where the slider shows the value. Defaults to `output`. */
  valueLabel?: NumberFieldValueLabel | undefined;
  /** Called with the value when a drag or a key press that moves a thumb ends. */
  onChangeEnd?: ((value: T) => void) | undefined;
  /** The id of an element with details about the slider. */
  'aria-details'?: string | undefined;
}

/**
 * The props the slider display of a number and of a range share: the field's props (a slider
 * always holds a value, so it is never required and never cleared), the track's and the range,
 * step, format and scale.
 */
export interface SliderFieldProps<T>
  extends Omit<FieldInputProps<T>, 'isRequired' | 'emptyValue'>, NumberTrackProps<T> {
  /** The lowest value. Defaults to 0. */
  minValue?: number | undefined;
  /** The highest value. Defaults to 100. */
  maxValue?: number | undefined;
  /** The step between values. Defaults to 1. */
  step?: number | undefined;
  /** How the value is formatted in the locale, in the output and each thumb's value text. */
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /** How values lie along the track. Defaults to `linear`. */
  scale?: NumberSliderScaleOption | undefined;
}

export type SliderValue = number | [number, number];

/**
 * The bounds and step a slider lays its values on (UIC-COMPOSITION-7.1): a bound that is not a finite
 * number reads as its default (0 and 100), and a step that is not finite and above 0 reads as 1.
 */
function readSliderGrid(props: {
  minValue?: number | undefined;
  maxValue?: number | undefined;
  step?: number | undefined;
}): SliderGrid {
  return {
    minValue: readBound(props.minValue, 0, 'NumberField minValue'),
    maxValue: readBound(props.maxValue, 100, 'NumberField maxValue'),
    step: readSizeProp(props.step, 1, 'NumberField step'),
  };
}

function readBound(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined || Number.isFinite(value)) return value ?? fallback;
  warnInDevelopment(
    `${name} must be a finite number; ${String(value)} reads as ${String(fallback)}.`,
  );
  return fallback;
}

/**
 * The field of a slider whose value is always on its grid (UIC-NUMBER-FIELD-5.2): a given value, default
 * or committed value is held snapped into the bounds and steps, a range in order, and a given or
 * held value off the grid (as the bounds or step change) moves onto it, reporting the change.
 */
export function useSliderField<T extends SliderValue, P extends SliderFieldProps<T>>(
  props: P,
  /** The value the field starts from without one, on the grid the props give. */
  toInitialValue: (grid: SliderGrid) => T,
  errorSources?: readonly FieldErrorSource<T>[],
) {
  const grid = readSliderGrid(props);
  const normalize = (value: T | undefined) =>
    value === undefined ? undefined : normalizeSliderValue(value, grid);
  const own = {
    ...props,
    value: normalize(props.value),
    defaultValue: normalize(props.defaultValue),
    committedValue: normalize(props.committedValue),
  };
  const control = useFieldControl<T, P>(own, {
    initialValue: normalizeSliderValue(toInitialValue(grid), grid),
    errorSources,
  });
  // The value the owner or the field holds, before it is snapped.
  const held = props.value ?? control.state.value;
  const settled = normalizeSliderValue(held, grid);
  // oxlint-disable-next-line typescript/unbound-method -- FieldState's members are closures from useFieldState, so they need no `this`.
  const { setValue } = control.state;
  // Each held value is reported moved once: an owner that renders again on the report but keeps
  // passing the same value off the grid would otherwise be told again on every render.
  const reported = useRef<T | undefined>(undefined);
  useLayoutEffect(() => {
    // On the grid again, nothing is outstanding: the next time this value falls off is news.
    if (isFieldValueEqual(settled, held)) {
      reported.current = undefined;
      return;
    }
    if (reported.current !== undefined && isFieldValueEqual(reported.current, held)) return;
    reported.current = held;
    setValue(settled);
  });
  return { ...control, grid };
}

/** The props `SliderControl` passes on to the slider and its thumbs. */
export type SliderOwnProps<T> = Pick<
  SliderFieldProps<T>,
  'onChangeEnd' | 'orientation' | 'formatOptions' | 'aria-details' | 'scale'
>;

interface SliderControlProps<T extends SliderValue> {
  state: FieldState<T>;
  control: FieldControlProps;
  /** The field label. It names the group, and each thumb with the thumb's own name before it. */
  label: string;
  /** The bounds and step the values lie on. */
  grid: SliderGrid;
  rest: SliderOwnProps<T>;
  marks: readonly NumberFieldMark[];
  valueLabel: NumberFieldValueLabel;
  /** The value the fill starts from, for a single thumb. */
  fillOffset?: number | undefined;
  /** Each thumb's own name, read before the label; a single thumb has none. */
  thumbLabels: readonly (string | undefined)[];
  /** The form name each thumb submits its value under. */
  thumbNames: readonly (string | undefined)[];
  /** Adjusts a new value against the previous one before the field takes it. */
  normalize?: ((next: T, previous: T) => T) | undefined;
}

interface TrackBounds {
  /** A value's position along the track, from 0 to 1. */
  toPercent: (value: number) => number;
  isVertical: boolean;
  /** The filled part of the track, from its low to its high value. */
  low: number;
  high: number;
}

const hooks = numberFieldHooks;

function toValues(value: SliderValue): number[] {
  return Array.isArray(value) ? value : [value];
}

/** The filled part of the track: between the thumbs of a range, else between the offset and the value. */
function resolveFill(
  values: number[],
  bounds: { minValue: number; maxValue: number; offset?: number | undefined },
) {
  if (values.length > 1) return { low: values[0] ?? 0, high: values.at(-1) ?? 0 };
  const origin = clamp(bounds.offset ?? bounds.minValue, bounds.minValue, bounds.maxValue);
  const value = values[0] ?? origin;
  return { low: Math.min(origin, value), high: Math.max(origin, value) };
}

function Mark({ mark, bounds }: { mark: NumberFieldMark; bounds: TrackBounds }) {
  const percent = `${bounds.toPercent(mark.value) * 100}%`;
  const isInRange = mark.value >= bounds.low && mark.value <= bounds.high;
  return (
    <span
      {...hooks.slot('mark', { inRange: isInRange })}
      aria-hidden="true"
      style={
        bounds.isVertical
          ? { position: 'absolute', bottom: percent }
          : { position: 'absolute', insetInlineStart: percent }
      }
    >
      {!isEmptyNode(mark.label) ? <span {...hooks.slot('mark-label')}>{mark.label}</span> : null}
    </span>
  );
}

interface SliderPartsProps extends Pick<
  SliderControlProps<SliderValue>,
  'marks' | 'valueLabel' | 'fillOffset' | 'thumbLabels' | 'thumbNames'
> {
  /** The number of thumbs. */
  count: number;
  bounds: TrackBounds;
  /** Receives the first thumb's input, the field's control. */
  inputRef: RefObject<HTMLInputElement | null>;
  field: ReturnType<typeof toAriaControlProps>;
}

/**
 * Marks each thumb input of the track `aria-readonly` while the slider is read-only, so assistive
 * technology does not offer to move a thumb that refuses changes. React Aria's thumb takes no such
 * prop, so the attribute is set on its input.
 */
function useReadOnlyThumbs(isReadOnly: boolean, count: number) {
  const trackRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    for (const input of trackRef.current?.querySelectorAll('input') ?? []) {
      if (isReadOnly) input.setAttribute('aria-readonly', 'true');
      else input.removeAttribute('aria-readonly');
    }
  }, [isReadOnly, count]);
  return trackRef;
}

/** The slider's parts: the value output, the track with its fill and marks, and the thumbs. */
function SliderParts({
  count,
  marks,
  bounds,
  valueLabel,
  fillOffset,
  thumbLabels,
  thumbNames,
  inputRef,
  field,
}: SliderPartsProps) {
  const form = useFieldFormOwner();
  const trackRef = useReadOnlyThumbs(field.isReadOnly === true, count);
  return (
    <>
      {valueLabel === 'output' ? <SliderOutput {...hooks.slot('output')} /> : null}
      <SliderTrack {...hooks.slot('track')} ref={trackRef}>
        <SliderFill {...hooks.slot('fill')} offset={fillOffset} />
        {marks.map((mark) => (
          <Mark key={mark.value} mark={mark} bounds={bounds} />
        ))}
        {Array.from({ length: count }, (_, index) => (
          <SliderThumb
            key={index}
            {...hooks.slot('thumb')}
            index={index}
            name={thumbNames[index]}
            form={form}
            aria-label={thumbLabels[index]}
            inputRef={index === 0 ? inputRef : undefined}
            // React Aria reports a thumb invalid only through this deprecated prop.
            isInvalid={field.isInvalid}
            aria-errormessage={field['aria-errormessage']}
          >
            {valueLabel === 'thumb'
              ? ({ state: thumb }) => (
                  <span {...hooks.slot('thumb-label')} aria-hidden="true">
                    {thumb.getThumbValueLabel(index)}
                  </span>
                )
              : null}
          </SliderThumb>
        ))}
      </SliderTrack>
    </>
  );
}

/**
 * A slider's group on React Aria's `Slider`, or on a `ScaledSlider` for a non-linear `scale`: the
 * value output, the track with its fill and marks, and one thumb per value. The value lives in the
 * field state; each drag or key press commits.
 */
export function SliderControl<T extends SliderValue>({
  state,
  control,
  label,
  grid,
  rest,
  marks,
  valueLabel,
  fillOffset,
  thumbLabels,
  thumbNames,
  normalize = (next) => next,
}: SliderControlProps<T>) {
  const { onChangeEnd, scale: scaleOption, ...aria } = rest;
  const inputRef = useObjectRef<HTMLInputElement>(control.ref);
  // The value set during this interaction; the field state's value is the last render's.
  const valueRef = useLatest(state.value);
  const isLocked = state.isReadOnly || state.isDisabled;
  const scale = resolveSliderScale(scaleOption, grid);
  const values = toValues(state.value);
  const bounds: TrackBounds = {
    toPercent: (value: number) => toTrackPercent(value, scale, grid),
    isVertical: aria.orientation === 'vertical',
    ...resolveFill(values, { ...grid, offset: fillOffset }),
  };
  // The slider takes the id, description and lock; each thumb reports the field's error.
  const field = toAriaControlProps(control);
  const slider = {
    ...aria,
    ...grid,
    id: field.id,
    // The group carries the label text: React Aria names each thumb after the group's own name.
    'aria-label': label,
    'aria-describedby': field['aria-describedby'],
    isDisabled: field.isDisabled,
    value: state.value,
    onChange: (next: T) => {
      if (isLocked) return;
      valueRef.current = normalize(next, valueRef.current);
      state.setValue(valueRef.current);
    },
    onChangeEnd: () => {
      if (isLocked) return;
      state.commit();
      onChangeEnd?.(valueRef.current);
    },
  };
  const parts = (
    <SliderParts
      {...{ marks, bounds, valueLabel, fillOffset, thumbLabels, thumbNames, inputRef, field }}
      count={values.length}
    />
  );
  return scale ? (
    <ScaledSlider<T> {...slider} slot={hooks.slot('slider')} scale={scale}>
      {parts}
    </ScaledSlider>
  ) : (
    <AriaSlider<T> {...slider} {...hooks.slot('slider')}>
      {parts}
    </AriaSlider>
  );
}
