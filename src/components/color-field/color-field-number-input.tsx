'use client';

import { type Ref, useCallback, useContext, useLayoutEffect, useRef } from 'react';
import {
  ColorPickerStateContext,
  Input,
  Label,
  NumberField,
  useLocale,
} from '../../primitives/index.js';
import { capitalizeText } from '../../utils/capitalize-text.js';
import { clamp } from '../../utils/clamp.js';
import { useWheelSteps } from '../../utils/use-wheel-steps.js';
import type { FieldIssue } from '../field/field.js';
import { TypedTextSync, useTypedText } from '../number-field/number-field.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { type ColorFieldAlphaScale, useAlphaControl } from './color-field-alpha.js';
import { colorFieldHooks as hooks } from './color-field-hooks.js';
import type { ColorFormatChannel, ColorFormatSpace } from './color-values.js';

/** Reports the issue of one input's typed text, or `null` once it has none. */
export type ReportInputIssue = (
  input: 'hex' | ColorFormatChannel,
  issue: FieldIssue | null,
) => void;

/**
 * A field's visible label: a short mark (`shown`, hidden from assistive technology) and the full
 * name in hidden text, so the input is named by the full name, which starts with the mark.
 */
export function ChannelLabel({ shown, name }: { shown: string; name: string }) {
  return (
    <Label {...hooks.slot('channel-label')}>
      <span aria-hidden="true">{shown}</span>
      <VisuallyHidden as="span">{name}</VisuallyHidden>
    </Label>
  );
}

/** A channel's letter, the first of its name, in capitals. */
function toInitial(name: string, locale: string): string {
  return Array.from(capitalizeText(name, locale))[0] ?? '';
}

/** Whole numbers are shown, and a typed fraction is read to be rounded, not refused as it is typed. */
const typedFraction = { maximumFractionDigits: 2 };

/** The name of a channel and what its number input shows and writes: the channel on its step grid. */
function useChannelControl(channel: ColorFormatChannel, space: ColorFormatSpace | undefined) {
  const picker = useContext(ColorPickerStateContext);
  const { locale } = useLocale();
  if (!picker) return null;
  const color = space ? picker.color.toFormat(space) : picker.color;
  const { minValue, maxValue, step } = color.getChannelRange(channel);
  const options = color.getChannelFormatOptions(channel);
  // A percent format writes the number a hundred times over: 40 of 100 is 0.4 to it.
  const scale = options.style === 'percent' && maxValue === 100 ? 100 : 1;
  const value = Number((Math.round(color.getChannelValue(channel) / step) * step).toFixed(2));
  const setValue = (next: number) => {
    const written = clamp(Number((next * scale).toFixed(2)), minValue, maxValue);
    if (written !== value) picker.setColor(color.withChannelValue(channel, written));
  };
  return {
    name: color.getChannelName(channel, locale),
    props: {
      value: value / scale,
      minValue: minValue / scale,
      maxValue: maxValue / scale,
      step: step / scale,
      formatOptions: { ...options, ...typedFraction },
      onChange: setValue,
    },
  };
}

type ChannelControl = NonNullable<ReturnType<typeof useChannelControl>>;

interface NumberInputProps {
  channel: ColorFormatChannel;
  inputRef?: Ref<HTMLInputElement> | undefined;
  onIssue: ReportInputIssue;
}

/**
 * A channel's number input, labelled visibly by the first letter of its localized name (R, G, B;
 * H, S, L or B; A) and named by the whole name. It reads typed text as a number field does
 * (`useTypedText`). The wheel over it steps the channel by its step, within its range, whether or
 * not it has focus.
 */
function NumberInput({
  channel,
  control: { name, props },
  inputRef: controlRef,
  onIssue,
}: NumberInputProps & { control: ChannelControl }) {
  const { locale } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { value, step, formatOptions } = props;
  const change = (next: number) => {
    if (Number.isFinite(next)) props.onChange(Number((Math.round(next / step) * step).toFixed(4)));
  };
  useWheelSteps(ref, (direction) => change(value + direction * step));
  const setDraftIssue = useCallback(
    (issue: FieldIssue | null) => onIssue(channel, issue),
    [channel, onIssue],
  );
  // The issue leaves with the input, as the picker closes or the format changes.
  useLayoutEffect(() => () => setDraftIssue(null), [setDraftIssue]);
  const text = useTypedText({ value, setDraftIssue }, { inputRef, controlRef, formatOptions });
  const { refusal } = text;
  return (
    <NumberField
      {...props}
      {...hooks.slot('channel', { channel })}
      ref={ref}
      isWheelDisabled
      isInvalid={refusal.refusedText !== undefined}
      // Rounded here: React Aria would snap 62.5% down to 62%, as binary fractions fall.
      commitBehavior="validate"
      onChange={refusal.guard(change)}
    >
      {({ state }) => (
        <>
          <TypedTextSync inputRef={inputRef} inputState={state} text={text} />
          <ChannelLabel shown={toInitial(name, locale)} name={name} />
          <Input
            {...hooks.slot('input')}
            {...refusal.inputProps}
            ref={text.ref}
            onPasteCapture={(event) => text.paste(event, state)}
          />
        </>
      )}
    </NumberField>
  );
}

/** The number input of a channel in the format's color space. */
export function ChannelInput({
  space,
  ...props
}: NumberInputProps & { space: ColorFormatSpace | undefined }) {
  const control = useChannelControl(props.channel, space);
  return control ? <NumberInput {...props} control={control} /> : null;
}

/** A localized, editable opacity in the host's scale. */
export function AlphaInput({
  scale,
  ...props
}: Omit<NumberInputProps, 'channel'> & { scale: ColorFieldAlphaScale }) {
  const { name, props: shown } = useAlphaControl(scale);
  const formatOptions = { ...shown.formatOptions, ...typedFraction };
  return (
    <NumberInput
      {...props}
      channel="alpha"
      control={{ name, props: { ...shown, formatOptions } }}
    />
  );
}
