'use client';

import { type Ref, useCallback, useContext, useRef } from 'react';
import { useUiStrings } from '../../core/provider.js';
import {
  ColorField as AriaColorField,
  ColorFieldContext,
  ColorPickerStateContext,
  Input,
  Label,
  NumberField,
  useLocale,
} from '../../primitives/index.js';
import { clamp } from '../../utils/clamp.js';
import { isFocused } from '../../utils/focus-target.js';
import { useWheelSteps } from '../../utils/use-wheel-steps.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { type ColorFieldAlphaScale, useAlphaControl } from './color-field-alpha.js';
import { colorFieldHooks as hooks } from './color-field-hooks.js';
import {
  type ColorFieldFormat,
  type ColorFormatChannel,
  type ColorFormatSpace,
  describeFormatInputs,
} from './color-values.js';

interface ColorFormatChoiceProps {
  format: ColorFieldFormat;
  /** The formats offered; fewer than two draw nothing. */
  formats: readonly ColorFieldFormat[];
  onFormatChange: (format: ColorFieldFormat) => void;
}

/** The format choice of the picker: one segment per offered format. */
export function ColorFormatChoice({ format, formats, onFormatChange }: ColorFormatChoiceProps) {
  const strings = useUiStrings();
  if (formats.length < 2) return null;
  return (
    <SegmentedChoice
      className={hooks.slotClass('format')}
      aria-label={strings.colorFormat}
      size="sm"
      sizing="content"
      options={formats.map((value) => ({ value, label: value.toUpperCase() }))}
      value={format}
      onChange={(value) => {
        if (value) onFormatChange(value as ColorFieldFormat);
      }}
    />
  );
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
      <ChannelLabel shown={name.charAt(0).toLocaleUpperCase(locale)} name={name} />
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
      <ChannelLabel shown={name.charAt(0).toLocaleUpperCase(locale)} name={name} />
      <Input {...hooks.slot('input')} ref={inputRef} />
    </NumberField>
  );
}

/**
 * The picker's hex input. It edits the color and keeps the picker's alpha, as its six digits hold
 * none: it takes the picker's color itself rather than through the picker's context, which would
 * set the color opaque. It shows `#` only beside the Alpha input, and is otherwise named without a
 * visible label.
 */
function HexInput({ showsAlpha }: { showsAlpha: boolean }) {
  const strings = useUiStrings();
  const picker = useContext(ColorPickerStateContext);
  return (
    <ColorFieldContext value={null}>
      <AriaColorField
        {...hooks.slot('hex')}
        aria-label={showsAlpha ? undefined : strings.hexColor}
        value={picker?.color}
        onChange={(next) => {
          if (!picker || !next) return;
          picker.setColor(next.withChannelValue('alpha', picker.color.getChannelValue('alpha')));
        }}
      >
        {showsAlpha ? <ChannelLabel shown="#" name={strings.hexColor} /> : null}
        <Input {...hooks.slot('input')} />
      </AriaColorField>
    </ColorFieldContext>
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
}: {
  format: ColorFieldFormat;
  showsAlpha: boolean;
  alphaScale: ColorFieldAlphaScale | undefined;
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
      {hasHex ? <HexInput showsAlpha={showsAlpha} /> : null}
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
