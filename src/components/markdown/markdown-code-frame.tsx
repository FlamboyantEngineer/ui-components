'use client';

import { type ReactNode, useRef } from 'react';
import { useScrollOverflow } from '../../utils/use-scroll-overflow.js';
import { markdownHooks as hooks } from './markdown-hooks.js';

/**
 * A code block, which the reader can focus while it overflows, to scroll it by keyboard
 * (UIC-MARKDOWN-2.4).
 */
export function MarkdownCodeFrame({
  language,
  children,
}: {
  language: string | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLPreElement>(null);
  const isOverflowing = useScrollOverflow(ref);
  return (
    <pre
      {...hooks.slot('code-block', { language })}
      ref={ref}
      tabIndex={isOverflowing ? 0 : undefined}
      dir="ltr"
    >
      <code>{children}</code>
    </pre>
  );
}
