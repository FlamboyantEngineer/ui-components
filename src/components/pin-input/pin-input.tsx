'use client';

import { memo } from 'react';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { fieldStrings, tableStrings } from '../../core/strings/index.js';
import { readCountProp } from '../../utils/number-props.js';
import {
  Field,
  type FieldInputProps,
  type FieldIssue,
  type FieldTextInputProps,
  useFieldControl,
} from '../field/field.js';
import { errorIssue } from '../field/field-issue.js';
import { PinInputCells, pinInputHooks as hooks } from './pin-input-cells.js';
import { filterPinCharacters, isPinCodeComplete, type PinInputType } from './pin-value.js';

export type { PinInputType } from './pin-value.js';

/**
 * The text-entry attributes a code field hands its cells: the hint in each empty cell, the first
 * cell's autofill hint (such as `one-time-code`, `off` by default) and the Enter key's label. The
 * keyboard follows `type`, and a code is never spell checked.
 */
export type PinInputTextInputProps = Pick<
  FieldTextInputProps,
  'placeholder' | 'autoComplete' | 'enterKeyHint'
>;

export interface PinInputProps extends FieldInputProps<string>, PinInputTextInputProps {
  /** How many characters the code has: one cell each, from 1 to 64. */
  length: number;
  /** The characters a cell takes. Defaults to `numeric`. */
  type?: PinInputType | undefined;
  /** Hides the characters, as a password input does. */
  isConcealed?: boolean | undefined;
  /**
   * Cell counts after which a decorative separator sits between the cells, such as `[3]` for a code
   * read as two groups of three. Defaults to none.
   */
  separators?: readonly number[] | undefined;
  /**
   * Called with a finished code: when an edit fills the last empty cell or brings a whole code at
   * once, and on Enter in a full code. Overwriting a cell of a full code does not call it.
   */
  onComplete?: ((value: string) => void) | undefined;
}

/**
 * The code's own issue: a character its cells do not take, then more or fewer characters than its
 * length (an empty code is the field's to require). A supplied value is checked as it is, never
 * rewritten, so an impossible code stays visible as invalid and blocks its form.
 */
function checkPinCode(
  value: string,
  cells: { length: number; type: PinInputType },
  strings: TextOfModules<[typeof fieldStrings, typeof tableStrings]>,
): FieldIssue | null {
  const { length, type } = cells;
  if (value === '') return null;
  if (filterPinCharacters(value, type) !== value) {
    return errorIssue(strings.patternMismatch, 'patternMismatch');
  }
  if (value.length > length) {
    return errorIssue(strings.tooLong(length), 'tooLong');
  }
  if (value.length < length) {
    return errorIssue(strings.tooShort(length), 'tooShort');
  }
  return null;
}

const noSeparators: readonly number[] = [];

/** The cells a code may have; a length that is no number at all draws six. */
const pinLengths = { min: 1, max: 64, fallback: 6 };

function PinInputContent({
  length: lengthProp,
  type = 'numeric',
  isConcealed = false,
  placeholder,
  autoComplete = 'off',
  enterKeyHint,
  separators = noSeparators,
  onComplete,
  ...props
}: PinInputProps) {
  const strings = useText(fieldStrings, tableStrings);
  const length = readCountProp(lengthProp, pinLengths, 'PinInput length');
  const { state, field, rest } = useFieldControl(props, {
    initialValue: '',
    emptyValue: '',
    check: (value) => checkPinCode(value, { length, type }, strings),
  });
  return (
    <Field
      {...field}
      {...hooks.root({
        className: field.className,
        data: { complete: isPinCodeComplete(state.value, { length, type }) },
      })}
      state={state}
      commitOnBlur
    >
      {(control) => (
        <PinInputCells
          control={control}
          state={state}
          cells={{ length, type, isConcealed, placeholder, autoComplete, enterKeyHint, separators }}
          name={rest.name}
          onComplete={onComplete}
        />
      )}
    </Field>
  );
}

/**
 * A field for a short code, such as a PIN or a one-time code: one single-character input per
 * character, in a group named by the label. Typing advances, Backspace erases and moves back, the
 * arrow keys move, and a paste fills the cells from the focused one. It has the field base's
 * validation, dirty state, restore, undo and menu, and reports a partly filled code.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const PinInput = /* @__PURE__ */ memo(PinInputContent) as typeof PinInputContent;
