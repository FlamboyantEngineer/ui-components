'use client';

import { type ComponentProps, useMemo } from 'react';
import { normalizeCodeSource } from './code-editing.js';
import { type CodeLanguage, type CodeSyntax, resolveCodeTokenizer } from './code-languages.js';
import { CodeSurface } from './code-surface.js';

export interface CodeLanguageOptions {
  /** Basic syntax preset. Defaults to plain `text`. */
  language?: CodeLanguage | undefined;
  /** Custom syntax rules; override the preset. An explicit tokenizer overrides both. */
  syntax?: CodeSyntax | undefined;
}

/**
 * The embedded editing surface without a find row of its own, for fields that offer no search. A
 * custom `syntax` builds its tokenizer once, not on every render.
 */
export function CodeSourceEditor({
  syntax,
  language = 'text',
  value,
  ...surface
}: ComponentProps<typeof CodeSurface> & CodeLanguageOptions) {
  const source = useMemo(() => normalizeCodeSource(value), [value]);
  const tokenize = useMemo(
    () => surface.tokenize ?? resolveCodeTokenizer({ language, syntax }),
    [surface.tokenize, language, syntax],
  );
  return <CodeSurface {...surface} value={source} language={language} tokenize={tokenize} />;
}
