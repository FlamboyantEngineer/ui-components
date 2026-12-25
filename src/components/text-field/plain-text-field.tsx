'use client';

import { memo, type ReactNode, type Ref, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { FocusEventProps, KeyboardEventProps } from '../../core/events.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { fieldStrings, tableStrings } from '../../core/strings/index.js';
import { TextField as AriaTextField } from '../../primitives/index.js';
import { isAutoGrowing } from '../../utils/use-auto-grow.js';
import type { TextCompletions } from '../completion-list/completion-list.js';
import {
  countCodePoints,
  Field,
  FieldFormValue,
  type FieldInputProps,
  type FieldTextInputProps,
  type StringRules,
  toAriaControlProps,
  toSpellCheckAttribute,
  useFieldControl,
  validateString,
} from '../field/field.js';
import { errorIssue } from '../field/field-issue.js';
import {
  TextFieldControl,
  type TextFieldControlProps,
  type TextFieldElement,
  TextFieldFrame,
  textFieldHooks as hooks,
  withCharacterCount,
} from './text-field-parts.js';
import { type TextFieldInput, useTextFieldInput } from './use-text-field-input.js';

/** The kind of text a single-line field takes: the input's `type`. */
export type TextFieldType = 'text' | 'email' | 'password' | 'search' | 'tel' | 'url';

/** The text field's props without its completions, for a field another component draws. */
export interface PlainTextFieldProps
  extends
    FieldInputProps<string>,
    StringRules,
    FieldTextInputProps,
    FocusEventProps,
    KeyboardEventProps {
  /** The kind of text on a single line, which sets the input's `type`. Defaults to `text`. */
  type?: TextFieldType | undefined;
  /** Edit several lines in a text area instead of one line in an input. */
  multiline?: boolean | undefined;
  /** Content inside the input's frame before the text: an icon, a unit or a button. */
  startAdornment?: ReactNode;
  /** Content inside the input's frame after the text. */
  endAdornment?: ReactNode;
  /** With `type="password"`, draws a toggle button after the text that shows it while pressed. */
  allowsReveal?: boolean | undefined;
  /** With `type="password"`, whether the text shows (controlled); the host may toggle it from its own control. */
  isRevealed?: boolean | undefined;
  /** With `type="password"`, whether the text shows at first while `isRevealed` is not given. Defaults to `false`. */
  defaultRevealed?: boolean | undefined;
  /** Called when the built-in reveal button asks to show or hide the text. */
  onRevealChange?: ((isRevealed: boolean) => void) | undefined;
  /** With `multiline`, the rows the text area shows at least; it grows with its text from there. */
  minRows?: number | undefined;
  /** With `multiline`, the rows the text area grows to at most before it scrolls. */
  maxRows?: number | undefined;
  /** Shows the text's length (counted as `getLength` counts it), against `maxLength` when set. */
  showCount?: boolean | undefined;
  /** Rewrites each typed, pasted or dropped edit before it becomes the value; the caret stays after the same accepted characters. */
  transformInput?: ((text: string) => string) | undefined;
  /** What the control shows while it does not have focus, such as a computed result; focus shows the value for editing. */
  displayValue?: string | undefined;
  /** Receives the single-line input while it is on the page. */
  inputRef?: Ref<HTMLInputElement> | undefined;
  /** Receives the multiline text area while it is on the page. */
  textAreaRef?: Ref<HTMLTextAreaElement> | undefined;
  /** Text events and suggestion-list ARIA for the input or text area itself. */
  controlProps?: TextFieldControlProps | undefined;
}

/** The character count: the text as the length rules check it (trimmed with `trim`), by `getLength`. */
function countCharacters(value: string, { trim, getLength }: StringRules): number {
  return (getLength ?? countCodePoints)(trim ? value.trim() : value);
}

// The HTML standard's valid email address, one address.
const emailPattern =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function isAbsoluteUrl(text: string): boolean {
  try {
    new URL(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * The browser's type check of an email or URL field, made on the value itself, so the field, its
 * form and a native submit agree: an email field takes one email address, a URL field an absolute
 * URL. Other types, and an empty value, have no type check.
 */
function checkTextType(
  value: string,
  type: TextFieldType | undefined,
  strings: TextOfModules<[typeof fieldStrings, typeof tableStrings]>,
) {
  const text = value.trim();
  if (text === '') return null;
  if (type === 'email' && !emailPattern.test(text)) {
    return errorIssue(strings.emailMismatch, 'typeMismatch');
  }
  if (type === 'url' && !isAbsoluteUrl(text)) {
    return errorIssue(strings.urlMismatch, 'typeMismatch');
  }
  return null;
}

/**
 * The field state, starting and clearing to an empty string, checked against the string rules, with
 * the refs of the control and of the text field element around it.
 */
export function useTextFieldControl({
  minLength,
  maxLength,
  pattern,
  trim,
  getLength,
  ...props
}: SubmittingTextFieldProps) {
  const strings = useText(fieldStrings, tableStrings);
  const controlRef = useRef<TextFieldElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const rules: StringRules = { minLength, maxLength, pattern, trim, getLength };
  const control = useFieldControl(props, {
    initialValue: '',
    emptyValue: '',
    check: (value) =>
      validateString(value, rules, strings) ?? checkTextType(value, props.type, strings),
  });
  return { ...control, rules, controlRef, boxRef };
}

/**
 * The input's `type`: `text` while a password is revealed, and while a display value shows in an
 * email or URL field, so the browser checks the value (through the field) and not that display.
 */
function toInputType(
  type: TextFieldType | undefined,
  { isRevealed, edit }: { isRevealed: boolean; edit: TextFieldInput },
): TextFieldType | undefined {
  if (isRevealed) return 'text';
  if (edit.showsDisplayValue && (type === 'email' || type === 'url')) return 'text';
  return type;
}

type RevealProps = Pick<
  PlainTextFieldProps,
  'allowsReveal' | 'isRevealed' | 'defaultRevealed' | 'onRevealChange'
>;

/**
 * The reveal state of a password field (UIC-TEXT-FIELD-3.5): whether its text shows, and the
 * built-in button's props while `allowsReveal` draws it. Another type keeps the state unused.
 */
function usePasswordReveal(
  { allowsReveal, isRevealed, defaultRevealed = false, onRevealChange }: RevealProps,
  field: { type: TextFieldType | undefined; label: string; isDisabled: boolean },
) {
  const [shown, setShown] = useControllableState(isRevealed, defaultRevealed, onRevealChange);
  const isPassword = field.type === 'password';
  const button =
    allowsReveal && isPassword
      ? { label: field.label, isRevealed: shown, isDisabled: field.isDisabled, onChange: setShown }
      : null;
  return { isShown: isPassword && shown, button };
}

interface SubmittingTextFieldProps extends PlainTextFieldProps {
  /**
   * What the form receives under `name` in place of the text, through a hidden input inside the
   * field; the input itself then submits nothing. The field state still holds `name`, so the
   * form's errors by name reach the field.
   */
  submittedValue?: string | undefined;
}

interface TextFieldViewProps {
  /** What `useTextFieldControl` returned. */
  text: ReturnType<typeof useTextFieldControl>;
  /** The control's completions, for a field that offers any. */
  completion?: TextCompletions | null;
  /** The list of completions, under the text field element. */
  completionList?: ReactNode;
}

/** Draws the text field: the control in its frame, inside the field's label, message and description. */
export function TextFieldView({ text, completion = null, completionList }: TextFieldViewProps) {
  const { state, field, rules, controlRef, boxRef } = text;
  const {
    multiline = false,
    placeholder,
    startAdornment,
    endAdornment,
    allowsReveal = false,
    isRevealed,
    defaultRevealed,
    onRevealChange,
    minRows,
    maxRows,
    showCount = false,
    spellCheck,
    transformInput,
    displayValue,
    onKeyDown,
    inputRef,
    textAreaRef,
    controlProps,
    submittedValue,
    ...rest
  } = text.rest;
  const input = { placeholder, transformInput, displayValue, onKeyDown, completion };
  const edit = useTextFieldInput({ state, multiline, ...input });
  const reveal = usePasswordReveal(
    { allowsReveal, isRevealed, defaultRevealed, onRevealChange },
    { type: rest.type, label: field.label, isDisabled: state.isDisabled },
  );
  const count = showCount ? countCharacters(state.value, rules) : null;
  const autosize = multiline && isAutoGrowing({ minRows, maxRows });
  const data = { multiline, autosize, displayValue: edit.showsDisplayValue };
  // The input shows the display value, so the value submits through a hidden input.
  const hiddenValue = submittedValue ?? (displayValue === undefined ? undefined : state.value);
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, data })}
      description={withCharacterCount(field.description, { count, maxLength: rules.maxLength })}
      state={state}
      commitOnBlur
    >
      {(control) => (
        <>
          <AriaTextField
            {...rest}
            {...toAriaControlProps(control)}
            {...hooks.slot('box')}
            ref={boxRef}
            name={hiddenValue === undefined ? rest.name : undefined}
            form={field.form}
            spellCheck={toSpellCheckAttribute(spellCheck)}
            type={toInputType(rest.type, { isRevealed: reveal.isShown, edit })}
            value={edit.text}
            onChange={edit.onChange}
          >
            <TextFieldFrame {...{ startAdornment, endAdornment }} reveal={reveal.button}>
              <TextFieldControl
                {...{ multiline, minRows, maxRows, edit, controlProps }}
                refs={{
                  control: controlRef,
                  field: control.ref,
                  input: inputRef,
                  textArea: textAreaRef,
                }}
              />
            </TextFieldFrame>
          </AriaTextField>
          {completionList}
          {hiddenValue === undefined ? null : (
            <FieldFormValue name={rest.name} value={hiddenValue} isDisabled={state.isDisabled} />
          )}
        </>
      )}
    </Field>
  );
}

/**
 * The text field with a form value apart from its text, for a field built on it that submits
 * another reading of the text (the raw characters of a mask). It offers no completions.
 */
export function SubmittingTextField(props: SubmittingTextFieldProps) {
  return <TextFieldView text={useTextFieldControl(props)} />;
}

/**
 * The text field for a component that needs no completions: `TextField` brings the completion list
 * along, so the library's own components draw this one.
 */
export const PlainTextField = /* @__PURE__ */ memo(function PlainTextField(
  props: PlainTextFieldProps,
) {
  return <TextFieldView text={useTextFieldControl(props)} />;
});
