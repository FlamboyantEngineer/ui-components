'use client';

import { type RefObject, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { fieldStrings } from '../../core/strings/index.js';
import { Button as AriaButton, Input, TextField } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { joinIds } from '../../utils/join-ids.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { useNativeReset } from '../../utils/use-native-reset.js';
import { ColorSwatch } from '../color-swatch/color-swatch.js';
import {
  type FieldControlProps,
  type FieldIssue,
  type FieldState,
  toAriaControlProps,
  toSpellCheckAttribute,
} from '../field/field.js';
import type { ColorFieldTextInputProps } from './color-field.js';
import { AlphaValue, type ColorFieldAlphaScale } from './color-field-alpha.js';
import { colorFieldHooks as hooks } from './color-field-hooks.js';
import { type ColorFieldFormat, storeColorText } from './color-values.js';

interface ColorEntryProps {
  control: FieldControlProps;
  state: FieldState<string | null>;
  label: string;
  /** The value as a CSS color, or `null` without one. */
  color: string | null;
  text: string;
  valueFormat: ColorFieldFormat;
  alphaScale: ColorFieldAlphaScale | undefined;
  /** Writes and stores the color with its alpha. */
  allowsTransparency: boolean;
  placeholder: string;
  /** The typed input's native text-entry attributes. */
  textInput: Omit<ColorFieldTextInputProps, 'placeholder'>;
  /** The issue of text typed into the picker, reported while the input's own text has none. */
  pickerIssue: FieldIssue | null;
}

/**
 * The problem with typed text that cannot become the value: empty text in a required field, or
 * text that is no color. Untouched text (`null`) is the value itself.
 */
function findDraftIssue(
  draft: string | null,
  {
    valueFormat,
    isRequired,
    strings,
  }: {
    valueFormat: ColorFieldFormat;
    isRequired: boolean;
    strings: TextOfModules<[typeof fieldStrings]>;
  },
): FieldIssue | null {
  if (draft === null) return null;
  if (!draft.trim()) {
    return isRequired
      ? { severity: 'error', message: strings.valueRequired, validity: 'valueMissing' }
      : null;
  }
  return storeColorText(draft, valueFormat) === null
    ? { severity: 'error', message: strings.colorUnreadable, validity: 'badInput' }
    : null;
}

/**
 * Typed text and the value it was typed against: `value` is the value the text left the field
 * with, `before` the value it started from.
 */
interface ColorDraft {
  text: string;
  value: string | null;
  before: string | null;
}

/** The text typed into the closed control's `input`, until it is applied or put back. */
function useColorDraft(
  input: RefObject<HTMLInputElement | null>,
  {
    state,
    valueFormat,
    allowsTransparency,
    pickerIssue,
  }: Pick<ColorEntryProps, 'state' | 'valueFormat' | 'allowsTransparency' | 'pickerIssue'>,
) {
  const strings = useText(fieldStrings);
  const [draft, setDraft] = useState<ColorDraft | null>(null);
  // A value that is not the one the text left the field with comes from elsewhere.
  if (draft && draft.value !== state.value) setDraft(null);
  const current = draft?.value === state.value ? draft : null;
  const draftIssue = findDraftIssue(current?.text ?? null, {
    valueFormat,
    isRequired: state.isRequired,
    strings,
  });
  // After every commit: the field keeps the issue it has while the report says the same.
  useLayoutEffect(() => state.setDraftIssue(draftIssue ?? pickerIssue));
  // The building block puts the first text back on the form's own reset listener, before a
  // listener that cancels the reset has run: the typed text stays until the reset goes through.
  const isResetting = useNativeReset(input, () => setDraft(null));
  const type = (text: string) => {
    if (isResetting()) return;
    const typed = storeColorText(text, valueFormat, allowsTransparency);
    const isCleared = typed === null && !text.trim() && !state.isRequired;
    const value = typed !== null || isCleared ? typed : state.value;
    if (value !== state.value) state.setValue(value);
    setDraft({ text, value, before: current?.before ?? state.value });
  };
  const putBack = () => {
    if (!current) return;
    setDraft(null);
    if (current.before !== state.value) state.setValue(current.before);
  };
  // Leaving the input keeps the color typed, or puts back the value text that is none started
  // from; the field commits once focus leaves it, so Tab reaches its restore button.
  const finish = ({ shouldCommit }: { shouldCommit: boolean }) => {
    if (draftIssue) putBack();
    else setDraft(null);
    if (shouldCommit) state.commit();
  };
  return { text: current?.text, type, putBack, finish };
}

/**
 * The typeable closed control: a swatch button that opens the picker, then a text input showing the
 * color in its format. Typed text that is a color in any CSS form sets the value as it is typed,
 * and empty text clears an optional one; the value commits on Enter or once focus leaves the field.
 * Other text blocks the form until it is corrected; Escape, Enter or leaving the input puts back the
 * value the typing started from. A value replaced from outside retires the typed text.
 */
export function ColorEntry({
  control,
  state,
  label,
  color,
  text,
  alphaScale,
  valueFormat,
  allowsTransparency,
  placeholder,
  textInput,
  pickerIssue,
}: ColorEntryProps) {
  const strings = useText(fieldStrings);
  const alphaId = useId();
  const { spellCheck, ...typing } = textInput;
  const aria = toAriaControlProps(control);
  const input = useRef<HTMLInputElement>(null);
  const inputRef = useMemo(() => mergeRefs<HTMLInputElement>(control.ref, input), [control.ref]);
  const draft = useColorDraft(input, { state, valueFormat, allowsTransparency, pickerIssue });
  return (
    <div {...hooks.slot('group')}>
      <AriaButton
        {...hooks.slot('trigger')}
        aria-label={strings.colorPicker(label)}
        isDisabled={control.disabled || control.readOnly}
      >
        <ColorSwatch color={color} size="sm" className={hooks.slotClass('swatch')} />
      </AriaButton>
      <TextField
        {...aria}
        aria-describedby={joinIds(
          aria['aria-describedby'],
          alphaScale && color ? alphaId : undefined,
        )}
        className={hooks.slotClass('entry')}
        spellCheck={toSpellCheckAttribute(spellCheck)}
        value={draft.text ?? text}
        onChange={draft.type}
        onBlur={() => draft.finish({ shouldCommit: false })}
        onKeyDown={(event) => {
          // Keys an input method composition owns neither apply nor drop the draft.
          if (isComposingKey(event.nativeEvent)) event.continuePropagation();
          else if (event.key === 'Enter') draft.finish({ shouldCommit: true });
          else if (event.key === 'Escape' && draft.text !== undefined) draft.putBack();
          else event.continuePropagation();
        }}
      >
        <Input
          {...typing}
          {...hooks.slot('input')}
          ref={inputRef}
          dir="ltr"
          placeholder={placeholder}
        />
      </TextField>
      {alphaScale && color ? <AlphaValue color={color} scale={alphaScale} id={alphaId} /> : null}
    </div>
  );
}
