'use client';

import type { ComponentProps, Ref, RefCallback, RefObject } from 'react';
import { useLocale } from '../../primitives/index.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useDotDecimal } from './dot-decimal.js';
import { useFilledText } from './filled-text.js';
import { usePercentText } from './percent-text.js';
import { type RefusalOwner, RefusedText, useRefusedGrouping } from './refused-grouping.js';

interface TypedText {
  ref: RefCallback<HTMLInputElement>;
  paste: ReturnType<typeof usePercentText>['paste'];
  refusal: ReturnType<typeof useRefusedGrouping>;
}

/**
 * The locale's own reading of the text typed into an input of React Aria's number field, before
 * React Aria parses it (UIC-NUMBER-FIELD-1.2): percents, the dot as the decimal sign and malformed
 * grouping. `ref` goes on the input, `paste` on its paste capture; `refusal` is `useRefusedGrouping`'s.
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
  useDotDecimal(inputRef, locale);
  const refusal = useRefusedGrouping(inputRef, owner, locale);
  return { ref, paste: percent.paste, refusal };
}

/**
 * What an input needs inside React Aria's number field, whose state is known only to its children:
 * its refused text is kept, and text the browser fills in is read and committed.
 */
export function TypedTextSync({
  inputRef,
  inputState,
  refusal,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  inputState: ComponentProps<typeof RefusedText>['inputState'] & { commit(text?: string): void };
  refusal: TypedText['refusal'];
}) {
  useFilledText(inputRef, (filled) => {
    refusal.read(filled);
    inputState.commit(filled);
  });
  return <RefusedText inputState={inputState} text={refusal.refusedText} />;
}
