'use client';

import { createContext, type ReactNode, useContext, useLayoutEffect, useState } from 'react';
import { VisuallyHidden } from '../components/visually-hidden/visually-hidden.js';
import { useText } from '../core/provider.js';
import { commonStrings } from '../core/strings/index.js';
import { isEmptyNode } from './is-empty-node.js';

const FilterReportContext = createContext<((text: string) => void) | null>(null);

/**
 * Wraps a search field and the list it narrows, and says in a hidden status what a `FilterNotice`
 * inside draws: focus stays in the field, so a screen reader would not hear that the list emptied.
 * The status is on the page before its text, since several screen readers skip one that enters with
 * its words. A list that shows no search field (`isFilterable` false) has none.
 */
export function FilterStatus({
  isFilterable = true,
  children,
}: {
  isFilterable?: boolean;
  children: ReactNode;
}) {
  const [text, setText] = useState('');
  return (
    <>
      {isFilterable ? <VisuallyHidden role="status">{text}</VisuallyHidden> : null}
      <FilterReportContext value={setText}>{children}</FilterReportContext>
    </>
  );
}

/**
 * What a list draws once its search leaves nothing. The enclosing `FilterStatus` says it once as it
 * appears, not again while the reader types on; a node that is no text is said as "No results".
 */
export function FilterNotice({ children }: { children: ReactNode }) {
  const strings = useText(commonStrings);
  const report = useContext(FilterReportContext);
  const node = typeof children === 'string' ? children : strings.noResults;
  const text = isEmptyNode(children) ? '' : node;
  useLayoutEffect(() => {
    report?.(text);
    return () => report?.('');
  }, [report, text]);
  return children;
}
