'use client';

import { type RefObject, useCallback, useEffect } from 'react';
import { toAsciiDigit } from '../../utils/ascii-digits.js';
import { isComposingInput, isComposingKey } from '../../utils/is-composing-key.js';
import { toNamedDigits } from '../../utils/locale-digits.js';
import { useLatest } from '../../utils/use-latest.js';
import { readFormatMinus, readLocaleSigns, toAsciiMinus } from './locale-signs.js';

/**
 * The decimal sign a typed dot stands for in a format and one numbering system of a locale: its own decimal sign
 * when that is not the dot and the dot is not its grouping sign either (`,` in French, Norwegian or
 * Russian), else `null`, as the dot already reads as itself or groups thousands there.
 */
function toDotDecimalSign(
  locale: string,
  formatOptions: Intl.NumberFormatOptions | undefined,
  numberingSystem?: string,
): string | null {
  const { decimal, group } = readLocaleSigns(locale, numberingSystem, formatOptions);
  return decimal === '.' || group === '.' ? null : decimal;
}

const decimalDigit = /\p{Nd}/u;

/**
 * The first digit of the text an entry goes into, the entry included, whose numbering system all of
 * it takes: React Aria refuses a text that mixes two.
 */
function findLeadingDigit(whole: string): string | undefined {
  return decimalDigit.exec(whole)?.[0];
}

/** A text with its digits written in the numbering system of `leading`, a digit of it. */
function toDigitsLike(text: string, leading: string | undefined): string {
  if (leading === undefined || !decimalDigit.test(text)) return text;
  const zero = (leading.codePointAt(0) ?? 0) - Number(toAsciiDigit(leading));
  return Array.from(text, (character) =>
    decimalDigit.test(character)
      ? String.fromCodePoint(zero + Number(toAsciiDigit(character)))
      : character,
  ).join('');
}

/**
 * The signs a typed dot becomes in a locale, by the digits of the text it goes into. Text of Latin
 * digits is read in the locale's Latin numbering system (React Aria reads `1234.5` in Arabic as
 * 1234.5 and refuses `1234٫`), text of the locale's own digits in its own system; a text without
 * digits counts as Latin. Pashto groups Latin digits with the dot, so there a dot after Latin
 * digits stays a dot.
 */
function toDotDecimalSigns(locale: string, formatOptions: Intl.NumberFormatOptions | undefined) {
  return {
    own: toDotDecimalSign(locale, formatOptions),
    latin: toDotDecimalSign(locale, formatOptions, 'latn'),
  };
}

/**
 * The dots of a text that can be a decimal sign: one after a letter or a slash ends the word of a
 * unit or currency instead (`Std.`, `лв.`, `B/.`).
 */
const signDot = /(^|[^\p{L}\p{M}/])\./gu;

/** The text an input event inserts: typed (`data`) or pasted and dropped (`dataTransfer`). */
function insertedText(event: Partial<Pick<InputEvent, 'data' | 'dataTransfer'>>): string | null {
  return event.data ?? event.dataTransfer?.getData('text/plain') ?? null;
}

/**
 * Writes over what the reader just typed into `element`, with the caret at `caret`, while its
 * `input` event is on its way to React, which then takes the text as typed.
 */
function writeTypedText(element: HTMLInputElement, text: string, caret: number) {
  // The value setter of input elements themselves: React tracks values set through the
  // element's own property, so text written with this one still reads to React as typed.
  // oxlint-disable-next-line typescript/unbound-method -- the prototype's own setter, called below with the input as `this`.
  const setInputText = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setInputText?.call(element, text);
  element.setSelectionRange(caret, caret);
}

/** What stays of the input's text when an entry replaces its selection. */
function readKeptText({ value, selectionStart, selectionEnd }: HTMLInputElement): string {
  return value.slice(0, selectionStart ?? value.length) + value.slice(selectionEnd ?? value.length);
}

/** Text as React Aria's number field reads it, given the whole text it is part of, itself last. */
export type SignRewrite = (text: string, whole: string) => string;

/**
 * Rewrites the text entered into `input` before React Aria's number field sees it, which would
 * refuse the reader's own signs: as the browser inserts text (`beforeinput`, keeping the caret and
 * the undo step), or, where nothing announced the insertion first, as the text changes (`input`).
 * Text an input method composes is left alone until the composition ends, as a change under it would
 * break it off: `onHold` gets it for the field's state, so a render in the meantime writes that text.
 */
export function useRewrittenEntry(
  input: RefObject<HTMLInputElement | null>,
  {
    rewrite,
    rewriteText,
    onHold,
  }: {
    /** Rewrites the text about to be inserted. */
    rewrite: SignRewrite;
    /** Rewrites the input's whole text once it changed. */
    rewriteText: (text: string) => string;
    onHold: (text: string) => void;
  },
): void {
  const latestHold = useLatest(onHold);
  useEffect(() => {
    const element = input.current;
    if (!element) return undefined;
    const onBeforeInput = (event: Event) => {
      const inserted = insertedText(event as Partial<InputEvent>);
      if (!inserted) return;
      const text = rewrite(inserted, readKeptText(element) + inserted);
      if (text === inserted) return;
      const document = element.ownerDocument as Partial<Pick<Document, 'execCommand'>>;
      const isComposing = isComposingInput(event);
      // Without the browser's own insertion, the text goes in and `input` rewrites it.
      if (!isComposing && !document.execCommand) return;
      event.stopImmediatePropagation();
      if (isComposing) return;
      event.preventDefault();
      // Browsers insert by command without announcing it, so React Aria is asked first: text it
      // refuses leaves the selection and the undo history alone, as when typed.
      const announced = new InputEvent('beforeinput', {
        data: text,
        inputType: 'insertText',
        bubbles: true,
        cancelable: true,
      });
      // The browser's own insertion keeps the caret and the undo history.
      if (element.dispatchEvent(announced)) document.execCommand?.('insertText', false, text);
    };
    // Whether the input holds composed text that React Aria has not read, as it would refuse it.
    let isHeld = false;
    const onInput = (event: Event) => {
      const { value, selectionEnd } = element;
      const text = rewriteText(value);
      const wasHeld = isHeld;
      isHeld = text !== value && isComposingInput(event);
      if (text === value) {
        // Cancelling the composition brings back the text React saw last, which it does not report.
        if (wasHeld) latestHold.current(value);
        return;
      }
      if (isHeld) {
        // React would write the field's last text over the one React Aria refuses.
        event.stopImmediatePropagation();
        latestHold.current(value);
        return;
      }
      const afterCaret = value.length - (selectionEnd ?? value.length);
      writeTypedText(element, text, Math.max(0, text.length - afterCaret));
    };
    // The composition ends, or focus leaves it, which ends it without a word in Chromium: the text
    // held arrives now, and `onInput` rewrites it.
    const release = () => {
      if (isHeld) element.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // A composition's Enter or Tab would commit the text, and put the value's back as it is unread.
      if (isComposingKey(event) && isHeld) event.stopPropagation();
      else release();
    };
    // The capture phase on the input runs before React Aria's listener there and React's own.
    element.addEventListener('beforeinput', onBeforeInput, { capture: true });
    element.addEventListener('input', onInput, { capture: true });
    element.addEventListener('compositionend', release, { capture: true });
    element.addEventListener('blur', release, { capture: true });
    element.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      element.removeEventListener('beforeinput', onBeforeInput, { capture: true });
      element.removeEventListener('input', onInput, { capture: true });
      element.removeEventListener('compositionend', release, { capture: true });
      element.removeEventListener('blur', release, { capture: true });
      element.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, [input, latestHold, rewrite, rewriteText]);
}

/**
 * The rewrite of the signs people type into what React Aria's number field reads in a locale and
 * format:
 *
 * - a dot becomes the locale's decimal sign (`toDotDecimalSign`), so `0.25` reads as `0,25` where
 *   the dot has no meaning of its own: people type the dot from a numeric keypad;
 * - a character that stands for a minus (`toAsciiMinus`) becomes the hyphen, which the field takes
 *   in every locale and format, unless it is the minus the field itself writes. Where a hyphen is no
 *   sign, or the field takes no negative numbers, React Aria refuses it as that hyphen;
 * - a digit of another script becomes the locale's where the locale names its digits
 *   (`toNamedDigits`), and elsewhere one of the digits the text already holds, so a Latin number pad
 *   edits a number shown as `١٢`.
 */
export function useSignRewrite(
  locale: string,
  formatOptions: Intl.NumberFormatOptions | undefined,
): SignRewrite {
  const { latin, own } = toDotDecimalSigns(locale, formatOptions);
  const minus = readFormatMinus(locale, formatOptions);
  return useCallback(
    (text, whole) => {
      const signed = Array.from(text, (character) =>
        character === minus ? character : toAsciiMinus(character),
      ).join('');
      const leading = findLeadingDigit(toNamedDigits(whole, locale));
      const entered = toDigitsLike(toNamedDigits(signed, locale), leading);
      const isLatin = leading === undefined || leading === toAsciiDigit(leading);
      const decimal = isLatin ? latin : own;
      if (decimal === null) return entered;
      return entered.replaceAll(signDot, (_, before: string) => before + decimal);
    },
    [latin, locale, minus, own],
  );
}
