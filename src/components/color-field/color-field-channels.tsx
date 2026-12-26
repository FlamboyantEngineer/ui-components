'use client';

import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import { ColorPickerStateContext, Input, parseColor, TextField } from '../../primitives/index.js';
import { isFocused } from '../../utils/focus-target.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isOneOf } from '../../utils/is-one-of.js';
import type { FieldIssue } from '../field/field.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import type { ColorFieldAlphaScale } from './color-field-alpha.js';
import { colorFieldHooks as hooks } from './color-field-hooks.js';
import {
  AlphaInput,
  ChannelInput,
  ChannelLabel,
  type ReportInputIssue,
} from './color-field-number-input.js';
import { type ColorFieldFormat, describeFormatInputs, toColorText } from './color-values.js';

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

/**
 * The picker's hex input. Typed or pasted text sets the color on Enter or when focus leaves, read
 * whole in any CSS form the closed field reads (hex with or without `#`, `rgb()`, `hsl()`, `hsb()`,
 * a color name); text that is no color stays, keeps the color and reports `colorUnreadable`
 * through `onIssue` until it is corrected, and empty text puts the color's text back. It never
 * changes the alpha, as its six digits hold none: an alpha in the text is dropped without a word.
 * It shows `#` only beside the Alpha input, and is otherwise named without a visible label.
 */
function HexInput({ showsAlpha, onIssue }: { showsAlpha: boolean; onIssue: ReportInputIssue }) {
  const strings = useText(fieldStrings);
  const picker = useContext(ColorPickerStateContext);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = picker?.color.toString('hex') ?? '';
  // Text that spells a color, with a `#` added to bare hex digits (`toColorText`), or `null`.
  const colorText = draft === null ? null : toColorText(draft);
  const isUnreadable = draft !== null && draft.trim() !== '' && colorText === null;
  useLayoutEffect(() => {
    onIssue(
      'hex',
      isUnreadable
        ? { severity: 'error', message: strings.colorUnreadable, validity: 'badInput' }
        : null,
    );
  }, [isUnreadable, onIssue, strings.colorUnreadable]);
  // The issue leaves with the input, as the picker closes or the format changes.
  useLayoutEffect(() => () => onIssue('hex', null), [onIssue]);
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
      <Input
        {...hooks.slot('input')}
        dir="ltr"
        autoComplete="off"
        autoCorrect="off"
        spellCheck="false"
      />
    </TextField>
  );
}

/** Reports the inputs' issues to the field, which holds one: that of the input refused first. */
function useInputIssues(onIssue: (issue: FieldIssue | null) => void): ReportInputIssue {
  const issuesRef = useRef(new Map<Parameters<ReportInputIssue>[0], FieldIssue>());
  return useCallback(
    (input, issue) => {
      const issues = issuesRef.current;
      if (issues.get(input)?.message === issue?.message) return;
      if (issue) issues.set(input, issue);
      else issues.delete(input);
      const [first = null] = issues.values();
      onIssue(first);
    },
    [onIssue],
  );
}

/**
 * The picker's inputs for its format: a hex input, or a number input per channel of the format's
 * color space, then alpha while the picker offers opacity.
 * A channel has a visible label, its initial.
 */
export function ColorChannelInputs({
  format,
  showsAlpha,
  alphaScale,
  onIssue,
}: {
  format: ColorFieldFormat;
  showsAlpha: boolean;
  alphaScale: ColorFieldAlphaScale | undefined;
  /** Reports the issue of text typed into an input, or `null` without one. */
  onIssue: (issue: FieldIssue | null) => void;
}) {
  const reportIssue = useInputIssues(onIssue);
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
      {hasHex ? <HexInput showsAlpha={showsAlpha} onIssue={reportIssue} /> : null}
      {channels.map((channel) =>
        channel === 'alpha' && alphaScale ? (
          <AlphaInput
            key={alphaScale}
            scale={alphaScale}
            inputRef={focusInput}
            onIssue={reportIssue}
          />
        ) : (
          <ChannelInput
            key={channel}
            channel={channel}
            space={space}
            inputRef={channel === 'alpha' ? focusInput : undefined}
            onIssue={reportIssue}
          />
        ),
      )}
    </div>
  );
}
