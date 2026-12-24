'use client';

import type { ClipboardEvent, ComponentProps, Ref, RefCallback, RefObject } from 'react';
import { useLocale } from '../../primitives/index.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useFilledText } from './filled-text.js';
import { usePercentText } from './percent-text.js';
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
  const percent = usePercentText(formatOptions, locale);
  const ref = useMergedRefs(inputRef, controlRef, percent.ref);
  const rewriteSigns = useSignRewrite(locale, formatOptions);
  const refusal = useRefusedGrouping(inputRef, owner, locale);
  const paste: TypedText['paste'] = (event, state) => {
    const { value, selectionStart, selectionEnd, readOnly } = event.currentTarget;
    // React Aria commits text pasted over the whole at once; any other paste is entered as typed.
    if (readOnly || selectionStart !== 0 || selectionEnd !== value.length) return;
    const pasted = event.clipboardData.getData('text/plain').trim();
    const text = percent.toText(rewriteSigns(pasted, pasted));
    if (text === pasted) return;
    event.preventDefault();
    event.stopPropagation();
    state.commit(text);
  };
  return { ref, paste, refusal, rewriteSigns };
}

/**
 * What an input needs inside React Aria's number field, whose state is known only to its children:
 * the signs typed into it are rewritten, its refused text is kept, and text the browser fills in is
 * read and committed.
 */
export function TypedTextSync({
  inputRef,
  inputState,
  text: { refusal, rewriteSigns },
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  inputState: ComponentProps<typeof RefusedText>['inputState'] & { commit(text?: string): void };
  text: Pick<TypedText, 'refusal' | 'rewriteSigns'>;
}) {
  useRewrittenEntry(inputRef, {
    rewrite: rewriteSigns,
    onHold: (held) => inputState.setInputValue(held),
  });
  useFilledText(inputRef, (filled) => {
    refusal.read(filled);
    inputState.commit(filled);
  });
  return <RefusedText inputState={inputState} text={refusal.refusedText} />;
}
