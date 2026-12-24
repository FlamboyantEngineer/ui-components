import { getSegmenter } from './intl-format.js';

const segment = (text: string) =>
  typeof Intl.Segmenter === 'function'
    ? getSegmenter(undefined, { granularity: 'grapheme' }).segment(text)
    : null;

/** A text's user-perceived characters, or its code points where the runtime cannot segment. */
export function* graphemes(text: string): Generator<string, void> {
  for (const part of segment(text) ?? text) yield typeof part === 'string' ? part : part.segment;
}

/** The first of a text's `graphemes`, without reading the rest; empty for an empty text. */
export function firstGrapheme(text: string): string {
  if (!text) return '';
  return segment(text)?.containing(0)?.segment ?? String.fromCodePoint(text.codePointAt(0) ?? 0);
}
