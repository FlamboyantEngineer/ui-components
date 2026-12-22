'use client';

import { type ClipboardEvent, type RefCallback, useCallback } from 'react';
import { getNumberFormat } from '../../utils/intl-format.js';
import { isComposingInput } from '../../utils/is-composing-key.js';
import { writeTypedText } from './dot-decimal.js';

/** The decimal signs of a locale, in its own digits and in Latin ones, and its own zero. */
function readDecimalSigns(locale: string) {
  const signOf = (numberingSystem?: string) =>
    getNumberFormat(locale, { numberingSystem })
      .formatToParts(1.5)
      .find((part) => part.type === 'decimal')?.value ?? '.';
  return { own: signOf(), latin: signOf('latn'), zero: getNumberFormat(locale, {}).format(0) };
}

type DecimalSigns = ReturnType<typeof readDecimalSigns>;

const exponentText = /^\s*([+-]?)(\d*)(\D?)(\d*)e([+-]?\d{1,3})\s*%?\s*$/i;

/** The digits of a number written with an exponent, without it, or `null` for any other text. */
function expandExponent(text: string, sign: string): string | null {
  const match = exponentText.exec(text);
  if (!match) return null;
  const [, minus = '', whole = '', dot = '', fraction = '', exponent = ''] = match;
  if (whole + fraction === '' || (dot !== '' && dot !== sign)) return null;
  const value = Number(`${whole || '0'}.${fraction || '0'}e${exponent}`);
  if (!Number.isFinite(value)) return null;
  const digits = getNumberFormat('en-US', {
    useGrouping: false,
    maximumFractionDigits: 20,
  }).format(value);
  return minus + digits.replace('.', sign);
}

/**
 * A percent as React Aria's parser reads it. The parser divides percents by moving the decimal sign
 * in the text, which loses the digits of a text that starts with the sign (`.5`) and miscounts those
 * of an exponent (`1e3`): the text gets its leading zero, and the exponent is written out.
 */
export function toPercentText(text: string, { own, latin, zero }: DecimalSigns): string {
  const expanded = expandExponent(text, latin);
  if (expanded !== null) return expanded;
  const first = text.search(/\p{Nd}/u);
  const sign = text[first - 1];
  if (first < 1 || (sign !== own && sign !== latin)) return text;
  const leading = /[0-9]/.test(text[first] ?? '') ? '0' : zero;
  return text.slice(0, first - 1) + leading + text.slice(first - 1);
}

/** What the handlers take from React Aria's number field: the commit of a text that replaces all. */
interface PercentTextState {
  commit(text?: string): void;
}

/**
 * Hands React Aria the text of a percent format as its parser reads it (`toPercentText`), as it is
 * typed (`ref`, on the input) and as it is pasted over the whole text (`paste`, in the capture
 * phase), which React Aria commits at once.
 */
export function usePercentText(
  formatOptions: Intl.NumberFormatOptions | undefined,
  locale: string,
) {
  const isPercent = formatOptions?.style === 'percent';
  const ref: RefCallback<HTMLInputElement> = useCallback(
    (element) => {
      if (!element || !isPercent) return undefined;
      const signs = readDecimalSigns(locale);
      const onInput = (event: Event) => {
        const { value, selectionEnd } = element;
        const text = toPercentText(value, signs);
        if (text === value || isComposingInput(event)) return;
        const fromEnd = value.length - (selectionEnd ?? value.length);
        writeTypedText(element, text, Math.max(0, text.length - fromEnd));
      };
      // The capture phase on the input runs before React Aria's listener and React's own.
      element.addEventListener('input', onInput, { capture: true });
      return () => element.removeEventListener('input', onInput, { capture: true });
    },
    [isPercent, locale],
  );
  const paste = (event: ClipboardEvent<HTMLInputElement>, state: PercentTextState) => {
    const { value, selectionStart, selectionEnd, readOnly } = event.currentTarget;
    if (!isPercent || readOnly || selectionStart !== 0 || selectionEnd !== value.length) return;
    const pasted = event.clipboardData.getData('text/plain').trim();
    const text = toPercentText(pasted, readDecimalSigns(locale));
    if (text === pasted) return;
    event.preventDefault();
    event.stopPropagation();
    state.commit(text);
  };
  return { ref, paste };
}
