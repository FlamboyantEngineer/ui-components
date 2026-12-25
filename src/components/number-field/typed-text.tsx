'use client';

import {
  type ClipboardEvent,
  type ComponentProps,
  type Ref,
  type RefCallback,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
} from 'react';
import { useLocale } from '../../primitives/index.js';
import { getNumberFormat } from '../../utils/intl-format.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useFilledText } from './filled-text.js';
import { toPercentText } from './percent-text.js';
import { type RefusalOwner, RefusedText, useRefusedGrouping } from './refused-grouping.js';
import { type SignRewrite, useRewrittenEntry, useSignRewrite } from './typed-signs.js';

/** What a paste takes from React Aria's number field: the commit of a text that replaces all. */
interface TextCommitState {
  commit(text?: string): void;
}

interface TypedText {
  ref: RefCallback<HTMLInputElement>;
  paste: (event: ClipboardEvent<HTMLInputElement>, state: TextCommitState) => void;
  refusal: ReturnType<typeof useRefusedGrouping>;
  rewriteSigns: SignRewrite;
  /** The whole text as React Aria reads it: its signs rewritten and, in a percent, its digits. */
  rewriteText: (text: string) => string;
  locale: string;
  /** The value as the locale writes it. */
  localeText: string;
}

/**
 * The locale's own reading of the text typed into an input of React Aria's number field, before
 * React Aria parses it (UIC-NUMBER-FIELD-1.2): percents, the dot as the decimal sign, the dashes
 * that stand for a minus and malformed grouping. `ref` goes on the input, `paste` on its paste
 * capture; `refusal` is `useRefusedGrouping`'s.
 */
export function useTypedText(
  owner: RefusalOwner,
  {
    inputRef,
    controlRef,
    formatOptions,
  }: {
    inputRef: RefObject<HTMLInputElement | null>;
    controlRef: Ref<HTMLInputElement> | undefined;
    formatOptions: Intl.NumberFormatOptions | undefined;
  },
): TypedText {
  const { locale } = useLocale();
  const ref = useMergedRefs(inputRef, controlRef);
  const rewriteSigns = useSignRewrite(locale, formatOptions);
  const isPercent = formatOptions?.style === 'percent';
  const rewriteText = useCallback(
    (text: string) => {
      const signed = rewriteSigns(text, text);
      return isPercent ? toPercentText(signed, locale) : signed;
    },
    [isPercent, locale, rewriteSigns],
  );
  const refusal = useRefusedGrouping(inputRef, owner, { locale, formatOptions });
  const paste: TypedText['paste'] = (event, state) => {
    const { value, selectionStart, selectionEnd, readOnly } = event.currentTarget;
    // React Aria commits text pasted over the whole at once; any other paste is entered as typed.
    if (readOnly || selectionStart !== 0 || selectionEnd !== value.length) return;
    const pasted = event.clipboardData.getData('text/plain').trim();
    const text = rewriteText(pasted);
    refusal.clear();
    const isRefused = refusal.read(text);
    if (!isRefused && text === pasted) return;
    event.preventDefault();
    event.stopPropagation();
    if (!isRefused) state.commit(text);
  };
  const localeText =
    owner.value === null ? '' : getNumberFormat(locale, formatOptions).format(owner.value);
  return { ref, paste, refusal, rewriteSigns, rewriteText, locale, localeText };
}

/**
 * Writes the value again when the provider's locale changes. React Aria formats it in the numbering
 * system of the text the input holds, so it would keep the digits of the locale before.
 */
function useLocaleText(
  inputState: { setInputValue(text: string): void },
  { locale, localeText }: Pick<TypedText, 'locale' | 'localeText'>,
) {
  const shownLocale = useRef(locale);
  useLayoutEffect(() => {
    if (shownLocale.current === locale) return;
    shownLocale.current = locale;
    inputState.setInputValue(localeText);
  });
}

/**
 * What an input needs inside React Aria's number field, whose state is known only to its children:
 * the signs typed into it are rewritten, its refused text is kept, text the browser fills in is
 * read and committed, and a new locale writes the value in its own digits.
 */
export function TypedTextSync({
  inputRef,
  inputState,
  text,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  inputState: ComponentProps<typeof RefusedText>['inputState'] & { commit(text?: string): void };
  text: Omit<TypedText, 'ref' | 'paste'>;
}) {
  const { refusal } = text;
  useLocaleText(inputState, text);
  useRewrittenEntry(inputRef, {
    rewrite: text.rewriteSigns,
    rewriteText: text.rewriteText,
    onHold: (held) => inputState.setInputValue(held),
  });
  useFilledText(inputRef, (filled) => {
    refusal.read(filled);
    inputState.commit(filled);
  });
  return <RefusedText inputState={inputState} text={refusal.refusedText} />;
}
