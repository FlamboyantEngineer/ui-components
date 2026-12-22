'use client';

import { type RefObject, useEffect } from 'react';
import { getNumberFormat } from '../../utils/intl-format.js';

/**
 * The decimal sign a typed dot stands for in one numbering system of a locale: its own decimal sign
 * when that is not the dot and the dot is not its grouping sign either (`,` in French, Norwegian or
 * Russian), else `null`, as the dot already reads as itself or groups thousands there.
 */
function toDotDecimalSign(locale: string, numberingSystem?: string): string | null {
  const parts = getNumberFormat(locale, { numberingSystem }).formatToParts(11_111.5);
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
  const group = parts.find((part) => part.type === 'group')?.value;
  return decimal === '.' || group === '.' ? null : decimal;
}

/** Any decimal digit that is not an ASCII one: the digits of a numbering system other than `latn`. */
const ownDigit = /[^\P{Nd}0-9]/u;

/**
 * The signs a typed dot becomes in a locale, by the digits of the text it goes into. Text of Latin
 * digits is read in the locale's Latin numbering system (React Aria reads `1234.5` in Arabic as
 * 1234.5 and refuses `1234٫`), text of the locale's own digits in its own system; a text without
 * digits counts as Latin. Pashto groups Latin digits with the dot, so there a dot after Latin
 * digits stays a dot.
 */
function toDotDecimalSigns(locale: string) {
  const own = toDotDecimalSign(locale);
  const ownSystem = getNumberFormat(locale, {}).resolvedOptions().numberingSystem;
  return { own, latin: ownSystem === 'latn' ? own : toDotDecimalSign(locale, 'latn') };
}

/** The text an input event inserts: typed (`data`) or pasted and dropped (`dataTransfer`). */
function insertedText(event: Partial<Pick<InputEvent, 'data' | 'dataTransfer'>>): string | null {
  return event.data ?? event.dataTransfer?.getData('text/plain') ?? null;
}

/**
 * Writes over what the reader just typed into `element`, with the caret at `caret`, while its
 * `input` event is on its way to React, which then takes the text as typed.
 */
export function writeTypedText(element: HTMLInputElement, text: string, caret: number) {
  // The value setter of input elements themselves: React tracks values set through the
  // element's own property, so text written with this one still reads to React as typed.
  // oxlint-disable-next-line typescript/unbound-method -- the prototype's own setter, called below with the input as `this`.
  const setInputText = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setInputText?.call(element, text);
  element.setSelectionRange(caret, caret);
}

/**
 * Writes each dot typed or pasted into `input` as the locale's decimal sign (`toDotDecimalSign`),
 * so the field reads `0.25` as `0,25` where the dot has no meaning of its own: people type the dot
 * from a numeric keypad. The insertion is rewritten before React Aria's number field sees it, which
 * would refuse the dot: as the browser inserts text (`beforeinput`, keeping the caret and the undo
 * step), or, where nothing announced the insertion first, as the text changes (`input`).
 */
export function useDotDecimal(input: RefObject<HTMLInputElement | null>, locale: string): void {
  const { latin, own } = toDotDecimalSigns(locale);
  useEffect(() => {
    const element = input.current;
    if (!element || (latin === null && own === null)) return;
    const signFor = (text: string) => (ownDigit.test(text) ? own : latin);
    const onBeforeInput = (event: Event) => {
      const inserted = insertedText(event as Partial<InputEvent>);
      const document = element.ownerDocument as Partial<Pick<Document, 'execCommand'>>;
      // Without the browser's own insertion, the dot goes in and `input` rewrites it.
      const sign = signFor(element.value + (inserted ?? ''));
      if (!inserted?.includes('.') || !document.execCommand || sign === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // The browser's own insertion keeps the caret and the undo history, and announces the
      // rewritten text again, which React Aria then takes.
      document.execCommand('insertText', false, inserted.replaceAll('.', sign));
    };
    const onInput = () => {
      const text = element.value;
      const sign = signFor(text);
      if (!text.includes('.') || sign === null) return;
      const caret = element.selectionEnd ?? text.length;
      const shift = (sign.length - 1) * (text.slice(0, caret).split('.').length - 1);
      writeTypedText(element, text.replaceAll('.', sign), caret + shift);
    };
    // The capture phase on the input runs before React Aria's listener there and React's own.
    element.addEventListener('beforeinput', onBeforeInput, { capture: true });
    element.addEventListener('input', onInput, { capture: true });
    return () => {
      element.removeEventListener('beforeinput', onBeforeInput, { capture: true });
      element.removeEventListener('input', onInput, { capture: true });
    };
  }, [input, latin, own]);
}
