'use client';

import { memo, useLayoutEffect, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { OpenStateProps } from '../../core/events.js';
import { useText } from '../../core/provider.js';
import { fieldStrings, tableStrings } from '../../core/strings/index.js';
import { type Color, ColorPicker, DialogTrigger } from '../../primitives/index.js';
import { useLockedOpenState } from '../../utils/use-locked-open-state.js';
import { ColorSwatch } from '../color-swatch/color-swatch.js';
import {
  Field,
  type FieldControlProps,
  FieldFormValue,
  type FieldInputProps,
  type FieldIssue,
  type FieldState,
  type FieldTextInputProps,
  FieldValueTrigger,
  useFieldControl,
} from '../field/field.js';
import { AlphaValue, type ColorFieldAlphaScale } from './color-field-alpha.js';
import { ColorEntry } from './color-field-entry.js';
import { colorFieldHooks as hooks } from './color-field-hooks.js';
import { type ColorFieldHueControl, ColorFieldPanel } from './color-field-panel.js';
import {
  type ColorFieldFormat,
  formatColor,
  isTranslucent,
  keepAlpha,
  toColorText,
  toStoredValue,
} from './color-values.js';

/** The text-entry props the typed input takes (`placeholder` is also the trigger's empty text). */
export type ColorFieldTextInputProps = Pick<
  FieldTextInputProps,
  'placeholder' | 'autoComplete' | 'inputMode' | 'spellCheck' | 'enterKeyHint'
>;

export interface ColorFieldProps
  extends FieldInputProps<string | null>, ColorFieldTextInputProps, OpenStateProps {
  /** How the color is written beside the swatch and edited in the picker (controlled). */
  format?: ColorFieldFormat | undefined;
  /** The initial format when uncontrolled. Defaults to `hex`. */
  defaultFormat?: ColorFieldFormat | undefined;
  /** Called with the format chosen in the picker. */
  onFormatChange?: ((format: ColorFieldFormat) => void) | undefined;
  /** The formats the picker offers to switch between; two or more draw a format choice. */
  formats?: readonly ColorFieldFormat[] | undefined;
  /**
   * How the value is stored. Defaults to lowercase hex: `#rrggbb`, or `#rrggbbaa` with alpha (while
   * transparency is allowed or the color is translucent).
   */
  valueFormat?: ColorFieldFormat | undefined;
  /**
   * Offers opacity for every color: the picker always has its alpha slider and input, and the
   * color is written and stored with its alpha (`#rrggbbaa`, `rgba()`). Without it the picker
   * offers opacity only for a translucent color, from the moment it shows one until it closes on
   * an opaque one, and an opaque color stays opaque.
   */
  allowsTransparency?: boolean | undefined;
  /** Show and edit opacity as 0–255 or 0.00–1.00. Without a scale, the picker uses percentages. */
  alphaScale?: ColorFieldAlphaScale | undefined;
  /** Preset colors the picker offers as swatches. */
  swatches?: readonly string[] | undefined;
  /** Adds a picker button that samples a color from the screen, where the browser can. */
  allowsEyeDropper?: boolean | undefined;
  /** Draws a text input to type a color into beside a swatch button, instead of a text trigger. */
  allowsTyping?: boolean | undefined;
  /** How the picker edits the hue: a slider (the default) or a wheel. */
  hueControl?: ColorFieldHueControl | undefined;
}

interface ColorTriggerProps {
  control: FieldControlProps;
  state: FieldState<string | null>;
  /** The value as a CSS color, or `null` without one. */
  color: string | null;
  text: string;
  alphaScale: ColorFieldAlphaScale | undefined;
}

/** A value that is no color, such as one loaded from elsewhere, is invalid rather than empty. */
function createColorCheck(message: string) {
  return (value: string | null): FieldIssue | null =>
    value !== null && value.trim() !== '' && toColorText(value) === null
      ? { severity: 'error', message, validity: 'badInput' }
      : null;
}

// The picker needs a color to show while the value is empty.
const emptyPickerColor = '#808080';

/**
 * The trigger is named by the field label and the color text, and stays focusable while read-only.
 * Backspace or Delete clears an optional value; every other key goes on to the field, for its undo
 * chords.
 */
function ColorTrigger({ control, state, color, text, alphaScale }: ColorTriggerProps) {
  const readout = alphaScale && color ? <AlphaValue color={color} scale={alphaScale} /> : null;
  return (
    <FieldValueTrigger control={control} state={state} hook={hooks.slot('trigger')}>
      {(valueId) => {
        const value = (
          <span
            {...hooks.slot('value', { placeholder: color === null })}
            // A color's notation runs left to right on any page, as code does.
            dir={color === null ? undefined : 'ltr'}
            id={readout ? undefined : valueId}
          >
            {text}
          </span>
        );
        return (
          <>
            <ColorSwatch color={color} size="sm" className={hooks.slotClass('swatch')} />
            {readout ? (
              <span id={valueId}>
                {value} {readout}
              </span>
            ) : (
              value
            )}
          </>
        );
      }}
    </FieldValueTrigger>
  );
}

/** The displayed color stays copyable when the separate opacity readout carries the rounding. */
function getColorDisplay(
  color: string | null,
  format: ColorFieldFormat,
  {
    allowsTransparency,
    alphaScale,
  }: { allowsTransparency: boolean; alphaScale: ColorFieldAlphaScale | undefined },
) {
  const preserveAlpha = alphaScale !== undefined;
  const text = color ? formatColor(color, format, { allowsTransparency, preserveAlpha }) : '';
  return { color, alphaScale, text };
}

/**
 * The color the picker shows: the one it last picked while the stored text is still the text that
 * color was stored as, else the stored color. Stored text cannot hold a grey's hue or black's
 * saturation, so reading the picker's color back from it would stop the hue slider on a grey.
 */
function usePickerColor(
  state: FieldState<string | null>,
  color: string | null,
  store: { showsAlpha: boolean; valueFormat: ColorFieldFormat; allowsTransparency: boolean },
) {
  const [picked, setPicked] = useState<{ color: Color; stored: string } | null>(null);
  const isCurrent = picked !== null && picked.stored === state.value;
  return {
    shown: isCurrent ? picked.color : (color ?? emptyPickerColor),
    pick: (next: Color) => {
      const kept = store.showsAlpha ? next : keepAlpha(next, color);
      const stored = toStoredValue(kept, store.valueFormat, store.allowsTransparency);
      setPicked({ color: kept, stored });
      state.setValue(stored);
    },
  };
}

/**
 * Whether the picker offers opacity: always with `allowsTransparency`, and otherwise while the
 * color is translucent, kept until the picker closes on an opaque color, so raising the alpha to
 * one does not take the slider away mid-drag.
 */
function useShowsAlpha(allowsTransparency: boolean, color: string | null, isOpen: boolean) {
  const translucent = isTranslucent(color);
  const [isKept, setKept] = useState(translucent);
  if (translucent && !isKept) setKept(true);
  if (!translucent && !isOpen && isKept) setKept(false);
  return allowsTransparency || translucent || isKept;
}

/**
 * The issue of text typed into the picker's inputs that is no color or number, shown as the field's issue:
 * by the field's own text input when it has one (`allowsTyping`), which reports its own text first.
 */
function useInputIssue(state: FieldState<string | null>, allowsTyping: boolean) {
  const [issue, setIssue] = useState<FieldIssue | null>(null);
  const { setDraftIssue } = state;
  useLayoutEffect(() => {
    if (!allowsTyping) setDraftIssue(issue);
  }, [allowsTyping, issue, setDraftIssue]);
  return [issue, setIssue] as const;
}

/**
 * Whether the picker is open: it opens only while the field is editable, closes when the field is
 * locked, and commits the picked color as it closes.
 */
function usePickerOpen(state: FieldState<string | null>, props: OpenStateProps) {
  const open = useLockedOpenState(props, state.isReadOnly || state.isDisabled);
  const changeOpen = (next: boolean) => {
    open.changeOpen(next);
    if (!next) state.commit();
  };
  return { isOpen: open.isOpen, changeOpen };
}

function ColorFieldContent({
  format,
  defaultFormat = 'hex',
  onFormatChange,
  formats = [],
  valueFormat = 'hex',
  swatches = [],
  allowsEyeDropper = false,
  allowsTyping = false,
  allowsTransparency = false,
  alphaScale,
  hueControl = 'slider',
  placeholder,
  autoComplete,
  inputMode,
  spellCheck,
  enterKeyHint,
  ...props
}: ColorFieldProps) {
  const strings = useText(fieldStrings, tableStrings);
  const check = createColorCheck(strings.colorUnreadable);
  const { state, field } = useFieldControl(props, { initialValue: null, emptyValue: null, check });
  const [shownFormat, setFormat] = useControllableState(format, defaultFormat, onFormatChange);
  const color = toColorText(state.value);
  const shownPlaceholder = placeholder ?? strings.noColor;
  const picker = usePickerOpen(state, props);
  const showsAlpha = useShowsAlpha(allowsTransparency, color, picker.isOpen);
  const pickerColor = usePickerColor(state, color, {
    showsAlpha,
    valueFormat,
    allowsTransparency,
  });
  const display = getColorDisplay(color, shownFormat, { allowsTransparency, alphaScale });
  const [inputIssue, setInputIssue] = useInputIssue(state, allowsTyping);
  const trigger = { ...display, text: display.text || shownPlaceholder };
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className })}
      state={state}
      commitOnBlur={allowsTyping}
    >
      {(control) => (
        <ColorPicker value={pickerColor.shown} onChange={pickerColor.pick}>
          <DialogTrigger isOpen={picker.isOpen} onOpenChange={picker.changeOpen}>
            {allowsTyping ? (
              <ColorEntry
                control={control}
                state={state}
                label={field.label}
                {...display}
                valueFormat={valueFormat}
                allowsTransparency={allowsTransparency}
                placeholder={shownPlaceholder}
                textInput={{ autoComplete, inputMode, spellCheck, enterKeyHint }}
                pickerIssue={inputIssue}
              />
            ) : (
              <ColorTrigger {...trigger} control={control} state={state} />
            )}
            <ColorFieldPanel
              label={field.label}
              state={state}
              format={shownFormat}
              formats={formats}
              onFormatChange={setFormat}
              showsAlpha={showsAlpha}
              alphaScale={alphaScale}
              swatches={swatches}
              allowsEyeDropper={allowsEyeDropper}
              hueControl={hueControl}
              onInputIssue={setInputIssue}
            />
          </DialogTrigger>
          <FieldFormValue name={props.name} value={state.value} isDisabled={state.isDisabled} />
        </ColorPicker>
      )}
    </Field>
  );
}

/**
 * A field for a color value, stored as lowercase hex (or in `valueFormat`) or `null`. Its trigger
 * shows a swatch and the color text (or, with `allowsTyping`, a swatch button and a text input) and
 * opens a picker: a format choice, a saturation and brightness area, a hue slider (and, with
 * `allowsTransparency` or a translucent color, an alpha slider), the format's inputs, an eye dropper, preset swatches and,
 * unless required, a Clear button. The picked color commits when the picker closes. With `name`, a hidden input submits the stored value.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const ColorField = /* @__PURE__ */ memo(ColorFieldContent) as typeof ColorFieldContent;

export type { ColorFieldAlphaScale } from './color-field-alpha.js';
export type { ColorFieldHueControl } from './color-field-panel.js';
export type { ColorFieldFormat } from './color-values.js';
