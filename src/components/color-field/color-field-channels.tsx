'use client';

import { type Ref, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import {
  ColorField as AriaColorField,
  ColorPickerStateContext,
  Input,
  Label,
  NumberField,
  parseColor,
  TextField,
  useLocale,
} from '../../primitives/index.js';
import { capitalizeText } from '../../utils/capitalize-text.js';
import { clamp } from '../../utils/clamp.js';
import { isFocused } from '../../utils/focus-target.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isOneOf } from '../../utils/is-one-of.js';
import { useWheelSteps } from '../../utils/use-wheel-steps.js';
import type { FieldIssue } from '../field/field.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { type ColorFieldAlphaScale, useAlphaControl } from './color-field-alpha.js';
import { colorFieldHooks as hooks } from './color-field-hooks.js';
import {
  type ColorFieldFormat,
  type ColorFormatChannel,
  type ColorFormatSpace,
  describeFormatInputs,
  toColorText,
} from './color-values.js';

interface ColorFormatChoiceProps {
  format: ColorFieldFormat;
  /** The formats offered; fewer than two draw nothing. */
  formats: readonly ColorFieldFormat[];
  onFormatChange: (format: ColorFieldFormat) => void;
}

/** The format choice of the picker: one segment per offered format. */
export function ColorFormatChoice({ format, formats, onFormatChange }: ColorFormatChoiceProps) {
  const strings = useText(fieldStrings);
  if (formats.length < 2) return null;
  return (
    <SegmentedChoice
      className={hooks.slotClass('format')}
      aria-label={strings.colorFormat}
      isReadOnly={false}
      size="sm"
      sizing="content"
      options={formats.map((value) => ({ id: value, label: value.toUpperCase() }))}
      value={format}
      onChange={(value) => {
        if (isOneOf(formats, value)) onFormatChange(value);
      }}
    />
  );
}

/** A channel's letter, the first of its name, in capitals. */
function toInitial(name: string, locale: string): string {
  return Array.from(capitalizeText(name, locale))[0] ?? '';
}

/**
 * A field's visible label: a short mark (`shown`, hidden from assistive technology) and the full
 * name in hidden text, so the input is named by the full name, which starts with the mark.
 */
function ChannelLabel({ shown, name }: { shown: string; name: string }) {
  return (
    <Label {...hooks.slot('channel-label')}>
      <span aria-hidden="true">{shown}</span>
      <VisuallyHidden as="span">{name}</VisuallyHidden>
    </Label>
  );
}

/**
 * A channel's number input, labelled visibly by the first letter of its localized name (R, G, B;
 * H, S, L or B; A) and named by the whole name. The wheel over it steps the channel by its step,
 * within its range, whether or not it has focus.
 */
function ChannelInput({
  channel,
  space,
  inputRef,
}: {
  channel: ColorFormatChannel;
  space: ColorFormatSpace | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
}) {
  const { locale } = useLocale();
  const picker = useContext(ColorPickerStateContext);
  const ref = useRef<HTMLDivElement>(null);
  const color = picker && space ? picker.color.toFormat(space) : picker?.color;
  const name = color?.getChannelName(channel, locale) ?? channel;
  useWheelSteps(ref, (direction) => {
    if (!picker) return;
    const current = space ? picker.color.toFormat(space) : picker.color;
    const range = current.getChannelRange(channel);
    // Onto the step grid, as the arrow keys step, so 50.2% steps to 51%.
    const steps = (current.getChannelValue(channel) - range.minValue) / range.step;
    const value = (Math.round(steps) + direction) * range.step + range.minValue;
    const next = clamp(Number(value.toFixed(6)), range.minValue, range.maxValue);
    picker.setColor(current.withChannelValue(channel, next));
  });
  return (
    <AriaColorField ref={ref} {...hooks.slot('channel')} channel={channel} colorSpace={space}>
      <ChannelLabel shown={toInitial(name, locale)} name={name} />
      <Input {...hooks.slot('input')} ref={inputRef} />
    </AriaColorField>
  );
}

/** A localized, editable opacity in the host's scale. */
function AlphaInput({
  scale,
  inputRef,
}: {
  scale: ColorFieldAlphaScale;
  inputRef: Ref<HTMLInputElement>;
}) {
  const { name, props } = useAlphaControl(scale);
  const { locale } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  useWheelSteps(ref, (direction) => {
    props.onChange(Number((props.value + direction * props.step).toFixed(2)));
  });
  return (
    <NumberField
      {...props}
      {...hooks.slot('channel', { channel: 'alpha' })}
      ref={ref}
      isWheelDisabled
    >
      <ChannelLabel shown={toInitial(name, locale)} name={name} />
      <Input {...hooks.slot('input')} ref={inputRef} />
    </NumberField>
  );
}

/**
 * The picker's hex input. Typed or pasted text sets the color on Enter or when focus leaves, read
 * whole in any CSS form the closed field reads (hex with or without `#`, `rgb()`, `hsl()`, `hsb()`,
 * a color name); text that is no color stays, keeps the color and reports `colorUnreadable`
 * through `onIssue` until it is corrected, and empty text puts the color's text back. It never
 * changes the alpha, as its six digits hold none: an alpha in the text is dropped without a word.
 * It shows `#` only beside the Alpha input, and is otherwise named without a visible label.
 */
function HexInput({
  showsAlpha,
  onIssue,
}: {
  showsAlpha: boolean;
  onIssue: (issue: FieldIssue | null) => void;
}) {
  const strings = useText(fieldStrings);
  const picker = useContext(ColorPickerStateContext);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = picker?.color.toString('hex') ?? '';
  // Text that spells a color, with a `#` added to bare hex digits (`toColorText`), or `null`.
  const colorText = draft === null ? null : toColorText(draft);
  const isUnreadable = draft !== null && draft.trim() !== '' && colorText === null;
  useLayoutEffect(() => {
    onIssue(
      isUnreadable
        ? { severity: 'error', message: strings.colorUnreadable, validity: 'badInput' }
        : null,
    );
  }, [isUnreadable, onIssue, strings.colorUnreadable]);
  // The issue leaves with the input, as the picker closes or the format changes.
  useLayoutEffect(() => () => onIssue(null), [onIssue]);
  const finish = () => {
    if (draft === null || isUnreadable) return;
    setDraft(null);
    if (!picker || colorText === null) return;
    const next = parseColor(colorText);
    picker.setColor(next.withChannelValue('alpha', picker.color.getChannelValue('alpha')));
  };
  return (
    <TextField
      {...hooks.slot('hex')}
      aria-label={showsAlpha ? undefined : strings.hexColor}
      value={draft ?? shown}
      onChange={setDraft}
      isInvalid={isUnreadable}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !isComposingKey(event.nativeEvent)) finish();
        else event.continuePropagation();
      }}
    >
      {showsAlpha ? <ChannelLabel shown="#" name={strings.hexColor} /> : null}
      <Input {...hooks.slot('input')} autoComplete="off" autoCorrect="off" spellCheck="false" />
    </TextField>
  );
}

/**
 * The picker's inputs for its format: a hex input, or a number input per channel of the format's
 * color space (React Aria `ColorField` with `channel`), then alpha while the picker offers opacity.
 * A channel has a visible label, its initial.
 */
export function ColorChannelInputs({
  format,
  showsAlpha,
  alphaScale,
  onHexIssue,
}: {
  format: ColorFieldFormat;
  showsAlpha: boolean;
  alphaScale: ColorFieldAlphaScale | undefined;
  /** Reports the hex input's issue with its text, or `null` without one. */
  onHexIssue: (issue: FieldIssue | null) => void;
}) {
  const hadFocus = useRef(false);
  // Each unit has its own text buffer. Keep focus when replacing the old input for a new scale.
  const focusInput = useCallback((element: HTMLInputElement | null) => {
    if (!element) return undefined;
    if (hadFocus.current) element.focus({ preventScroll: true });
    return () => {
      hadFocus.current = isFocused(element);
    };
  }, []);
  const { hasHex, space, channels } = describeFormatInputs(format, showsAlpha);
  return (
    <div {...hooks.slot('channels')}>
      {hasHex ? <HexInput showsAlpha={showsAlpha} onIssue={onHexIssue} /> : null}
      {channels.map((channel) =>
        channel === 'alpha' && alphaScale ? (
          <AlphaInput key={alphaScale} scale={alphaScale} inputRef={focusInput} />
        ) : (
          <ChannelInput
            key={channel}
            channel={channel}
            space={space}
            inputRef={channel === 'alpha' ? focusInput : undefined}
          />
        ),
      )}
    </div>
  );
}
