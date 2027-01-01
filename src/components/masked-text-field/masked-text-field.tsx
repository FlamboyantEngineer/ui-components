'use client';

import {
  type CompositionEvent,
  type KeyboardEvent,
  memo,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { createHooks } from '../../core/hooks.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import { isComposingInput } from '../../utils/is-composing-key.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useLatest } from '../../utils/use-latest.js';
import { useAnnounce } from '../announcer/announcer.js';
import type { FieldIssues } from '../field/field.js';
import { errorIssue } from '../field/field-issue.js';
import {
  type PlainTextFieldProps,
  SubmittingTextField,
  type TextFieldControlProps,
  type TextFieldElement,
} from '../text-field/text-field.js';
import {
  deleteAcrossLiterals,
  dropsKeptCharacters,
  isMaskComplete,
  isNumericMask,
  maskPlaceholder,
  maskText,
  type MaskToken,
  overfillsMask,
  parseTextMask,
  readMaskValue,
  type TextMask,
  unmaskText,
} from './text-mask.js';

/** What a masked field submits with its form: the raw characters, or the formatted text. */
export type MaskedTextFieldFormValue = 'raw' | 'formatted';

export interface MaskedTextFieldProps extends Omit<
  PlainTextFieldProps,
  | 'type'
  | 'multiline'
  | 'minRows'
  | 'maxRows'
  | 'textAreaRef'
  | 'transformInput'
  | 'displayValue'
  | 'allowsReveal'
  | 'isRevealed'
  | 'defaultRevealed'
  | 'onRevealChange'
  | 'showCount'
  | 'minLength'
  | 'maxLength'
  | 'pattern'
  | 'trim'
  | 'getLength'
> {
  /**
   * The mask: `9` takes a digit, `a` a letter, `A` a letter in upper case and `*` a letter or a
   * digit; every other character is a literal separator, and `\` makes the next one literal.
   */
  mask: string;
  /** The tokens the mask reads instead of the default ones, each a one-character test. */
  tokens?: Readonly<Record<string, MaskToken>> | undefined;
  /** What the form submits under `name`. Defaults to `raw`. */
  formValue?: MaskedTextFieldFormValue | undefined;
}

const hooks = createHooks('masked-text-field');

/**
 * Backspace and Delete at a collapsed caret next to literals (UIC-MASKED-TEXT-FIELD-2.2): the key
 * removes the nearest slot character past them, and the caret is put back where it was once the
 * value renders.
 */
function useLiteralDeletion({
  input,
  mask,
  setRaw,
}: {
  input: RefObject<HTMLInputElement | null>;
  mask: TextMask;
  setRaw: (raw: string) => void;
}) {
  const caret = useRef<number | null>(null);
  const [revision, renderAgain] = useReducer((count: number) => count + 1, 0);
  useLayoutEffect(() => {
    const at = caret.current;
    caret.current = null;
    if (at !== null) input.current?.setSelectionRange(at, at);
  }, [revision, input]);
  return (event: KeyboardEvent) => {
    const control = input.current;
    // A chord with Alt, Control or Meta deletes a word, which the browser does and the mask reads.
    if (!control || control.readOnly || !isFreeEditKey(event.nativeEvent)) return;
    if (event.key !== 'Backspace' && event.key !== 'Delete') return;
    const { selectionStart, selectionEnd } = control;
    if (selectionStart === null || selectionStart !== selectionEnd) return;
    const direction = event.key === 'Backspace' ? -1 : 1;
    const edit = deleteAcrossLiterals(control.value, selectionStart, { direction, mask });
    if (!edit) return;
    event.preventDefault();
    setRaw(edit.raw);
    caret.current = edit.caret;
    renderAgain();
  };
}

/** The input events that insert text, and those of them that bring it from elsewhere. */
const insertions = new Set(['insertText', 'insertFromPaste', 'insertFromDrop']);
const pastes = new Set(['insertFromPaste', 'insertFromDrop']);

/**
 * The text around the range an input event replaces, and what it puts there: the selection, or
 * the character before or after a collapsed caret for Backspace and Delete. `null` for an event
 * whose range the field cannot tell (a word deletion at a caret), which the mask then reads as
 * the browser writes it.
 */
function readEdit(element: HTMLInputElement, { inputType, data, dataTransfer }: InputEvent) {
  const text = element.value;
  let start = element.selectionStart ?? text.length;
  let end = element.selectionEnd ?? start;
  const isInsertion = insertions.has(inputType);
  if (!isInsertion && !inputType.startsWith('delete')) return null;
  if (start === end && !isInsertion) {
    if (inputType === 'deleteContentBackward') start = Math.max(0, start - 1);
    else if (inputType === 'deleteContentForward') end = Math.min(text.length, end + 1);
    else return null;
  }
  const inserted = isInsertion ? (data ?? dataTransfer?.getData('text/plain') ?? '') : '';
  return {
    before: text.slice(0, start),
    removed: text.slice(start, end),
    inserted,
    after: text.slice(end),
  };
}

/**
 * Refuses an insertion that brings more accepted characters than the slots left free
 * (UIC-MASKED-TEXT-FIELD-2.1), before the browser writes it: a key typed into a full mask changes
 * nothing, and a paste or a drop too long for the mask is refused whole rather than cut, which the
 * field says (`isPasteRefused`, announced too) until `clear` is called for the next edit it takes.
 * The capture phase on the input runs before React's own listener.
 */
function useOverfillRefusal(input: RefObject<HTMLInputElement | null>, mask: TextMask) {
  const strings = useText(commonStrings, fieldStrings);
  const announce = useAnnounce();
  const [isPasteRefused, setPasteRefused] = useState(false);
  const refusePaste = useLatest(() => {
    setPasteRefused(true);
    announce(strings.maskTooLong);
  });
  useEffect(() => {
    const element = input.current;
    if (!element) return;
    const onBeforeInput = (event: Event) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- this listener is added for beforeinput, which browsers send as an InputEvent
      const { inputType } = event as InputEvent;
      if (isComposingInput(event) || element.readOnly) return;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as above
      const edit = readEdit(element, event as InputEvent);
      if (!edit) return;
      const isOverfilled = insertions.has(inputType) && overfillsMask(edit, mask);
      if (!isOverfilled && !dropsKeptCharacters(edit, mask)) return;
      event.preventDefault();
      if (isOverfilled && pastes.has(inputType)) refusePaste.current();
    };
    element.addEventListener('beforeinput', onBeforeInput, { capture: true });
    return () => element.removeEventListener('beforeinput', onBeforeInput, { capture: true });
  }, [input, mask, refusePaste]);
  return { isPasteRefused, clear: () => setPasteRefused(false) };
}

/**
 * The text of an input method composition, kept as the browser writes it: the mask reads it once
 * the composition ends, so an upper-case token never rewrites a candidate the reader is choosing.
 */
function useComposition({
  controlProps,
  onEnd,
}: {
  controlProps: TextFieldControlProps | undefined;
  onEnd: (text: string) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const isComposing = useRef(false);
  return {
    text,
    isActive: () => isComposing.current,
    edit: setText,
    controlProps: {
      ...controlProps,
      onCompositionStart: (event: CompositionEvent<TextFieldElement>) => {
        isComposing.current = true;
        setText(event.currentTarget.value);
        controlProps?.onCompositionStart?.(event);
      },
      onCompositionEnd: (event: CompositionEvent<TextFieldElement>) => {
        isComposing.current = false;
        setText(null);
        onEnd(event.currentTarget.value);
        controlProps?.onCompositionEnd?.(event);
      },
    },
  };
}

function MaskedTextFieldContent({
  mask: pattern,
  tokens,
  formValue = 'raw',
  value,
  defaultValue,
  committedValue,
  onChange,
  onCommit,
  validate,
  name,
  placeholder,
  inputMode,
  onKeyDown,
  inputRef,
  controlProps,
  className,
  description,
  ...props
}: MaskedTextFieldProps) {
  const strings = useText(commonStrings, fieldStrings);
  const mask = useMemo(() => parseTextMask(pattern, tokens), [pattern, tokens]);
  // Typed text is formatted; a value the host gives may be raw or formatted.
  const toRaw = (text: string) => unmaskText(text, mask);
  const readValue = (given: string) => readMaskValue(given, mask);
  const toText = (given: string | undefined) =>
    given === undefined ? undefined : maskText(readValue(given), mask);
  const [raw, setRaw] = useControllableState(
    value === undefined ? undefined : readValue(value),
    readValue(defaultValue ?? ''),
    onChange,
  );
  const [input, ref] = useForwardedRef(inputRef);
  // A refused paste says so in place of the description until the next edit the field takes.
  const refusal = useOverfillRefusal(input, mask);
  const takeRaw = (next: string) => {
    refusal.clear();
    setRaw(next);
  };
  const composition = useComposition({ controlProps, onEnd: (text) => takeRaw(toRaw(text)) });
  const isComplete = isMaskComplete(raw, mask);
  const check = (text: string): FieldIssues => {
    const characters = toRaw(text);
    if (characters !== '' && !isMaskComplete(characters, mask)) {
      return errorIssue(strings.maskIncomplete, 'patternMismatch');
    }
    return validate?.(characters);
  };
  const deleteKey = useLiteralDeletion({ input, mask, setRaw: takeRaw });
  return (
    <SubmittingTextField
      {...props}
      {...hooks.root({ className, data: { complete: isComplete } })}
      description={refusal.isPasteRefused ? strings.maskTooLong : description}
      value={composition.text ?? maskText(raw, mask)}
      defaultValue={toText(defaultValue)}
      committedValue={toText(committedValue)}
      onChange={(text) => (composition.isActive() ? composition.edit(text) : takeRaw(toRaw(text)))}
      // The slots of a mask run left to right on any page.
      controlProps={{ dir: 'ltr', ...composition.controlProps }}
      onCommit={onCommit ? (text) => onCommit(toRaw(text)) : undefined}
      validate={check}
      transformInput={(text) => maskText(toRaw(text), mask)}
      name={name}
      submittedValue={formValue === 'raw' ? raw : undefined}
      placeholder={placeholder ?? maskPlaceholder(mask)}
      inputMode={inputMode ?? (isNumericMask(mask) ? 'numeric' : undefined)}
      inputRef={ref}
      onKeyDown={(event) => {
        deleteKey(event);
        if (!event.isDefaultPrevented()) onKeyDown?.(event);
      }}
    />
  );
}

/**
 * A text field with a fixed token mask (`(999) 999-9999`, `AAA-9999`). Its value is the raw
 * characters the slots hold, never the separators; the input shows them formatted, with each
 * literal written once a slot after it is filled. Typing, pasting, dropping and autofill keep only
 * the characters each slot accepts, the caret stays after the same accepted characters, and
 * Backspace and Delete next to a separator remove the nearest character past it.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const MaskedTextField = /* @__PURE__ */ memo(
  MaskedTextFieldContent,
) as typeof MaskedTextFieldContent;

export type { MaskToken } from './text-mask.js';
