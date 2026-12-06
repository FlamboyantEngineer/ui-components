'use client';

import { type RefObject, useEffect } from 'react';
import { getNumberFormat } from '../../utils/intl-format.js';

/**
 * The decimal sign a typed dot stands for in a locale: its own decimal sign when that is not the
 * dot and the dot is not its grouping sign either (`,` in French, Norwegian or Russian), else
 * `null`, as the dot already reads as itself or groups thousands there.
 */
function toDotDecimalSign(locale: string): string | null {
  const parts = getNumberFormat(locale, {}).formatToParts(11_111.5);
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
  const group = parts.find((part) => part.type === 'group')?.value;
  return decimal === '.' || group === '.' ? null : decimal;
}

/** The text an input event inserts: typed (`data`) or pasted and dropped (`dataTransfer`). */
function insertedText(event: Partial<Pick<InputEvent, 'data' | 'dataTransfer'>>): string | null {
  return event.data ?? event.dataTransfer?.getData('text/plain') ?? null;
}

/**
 * Writes each dot typed or pasted into `input` as the locale's decimal sign (`toDotDecimalSign`),
 * so the field reads `0.25` as `0,25` where the dot has no meaning of its own: people type the dot
 * from a numeric keypad. The insertion is rewritten before React Aria's number field sees it, which
 * would refuse the dot: as the browser inserts text (`beforeinput`, keeping the caret and the undo
 * step), or, where nothing announced the insertion first, as the text changes (`input`).
 */
export function useDotDecimal(input: RefObject<HTMLInputElement | null>, locale: string): void {
  const sign = toDotDecimalSign(locale);
  useEffect(() => {
    const element = input.current;
    // The value setter of input elements themselves: React tracks values set through the
    // element's own property, so text written with this one still reads to React as typed.
    // oxlint-disable-next-line typescript/unbound-method -- the prototype's own setter, called below with the input as `this`.
    const setInputText = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (!element || sign === null || !setInputText) return;
    const onBeforeInput = (event: Event) => {
      const inserted = insertedText(event as Partial<InputEvent>);
      const document = element.ownerDocument as Partial<Pick<Document, 'execCommand'>>;
      // Without the browser's own insertion, the dot goes in and `input` rewrites it.
      if (!inserted?.includes('.') || !document.execCommand) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // The browser's own insertion keeps the caret and the undo history, and announces the
      // rewritten text again, which React Aria then takes.
      document.execCommand('insertText', false, inserted.replaceAll('.', sign));
    };
    const onInput = () => {
      const text = element.value;
      if (!text.includes('.')) return;
      const caret = element.selectionEnd ?? text.length;
      const shift = (sign.length - 1) * (text.slice(0, caret).split('.').length - 1);
      setInputText.call(element, text.replaceAll('.', sign));
      element.setSelectionRange(caret + shift, caret + shift);
    };
    // The capture phase on the input runs before React Aria's listener there and React's own.
    element.addEventListener('beforeinput', onBeforeInput, { capture: true });
    element.addEventListener('input', onInput, { capture: true });
    return () => {
      element.removeEventListener('beforeinput', onBeforeInput, { capture: true });
      element.removeEventListener('input', onInput, { capture: true });
    };
  }, [input, sign]);
}
