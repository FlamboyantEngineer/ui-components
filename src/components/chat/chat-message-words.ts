import { readMarkdownWords } from '../markdown/markdown-words.js';
import { parseMarkdown } from '../markdown/parse-markdown.js';
import { toExcerpt } from './chat-model.js';
import type { ChatTextFormat } from './chat-part.js';
import type { ChatMessageData } from './chat-parts.js';

/**
 * Each message's words by the format its text was read in. A message keeps its identity between
 * renders, so a long answer is parsed for its words once.
 */
const knownWords = new WeakMap<ChatMessageData, { format: ChatTextFormat; words: string }>();

/** The words a message says, without Markdown's marks: its text parts and its code, in order. */
export function readMessageWords(
  message: ChatMessageData,
  format: ChatTextFormat = 'markdown',
): string {
  const known = knownWords.get(message);
  if (known?.format === format) return known.words;
  const words = message.parts
    .flatMap((part) => {
      if (part.type === 'code') return [part.code];
      if (part.type !== 'text') return [];
      const isMarkdown = (part.format ?? format) === 'markdown';
      return [isMarkdown ? readMarkdownWords(parseMarkdown(part.text).children) : part.text];
    })
    .join('\n\n');
  knownWords.set(message, { format, words });
  return words;
}

/** What a quote shows of a message: the start of its words, else its files' names as `listNames` joins them. */
export function readMessageExcerpt(
  message: ChatMessageData,
  format: ChatTextFormat | undefined,
  listNames: (names: string[]) => string,
): string {
  const excerpt = toExcerpt(readMessageWords(message, format));
  if (excerpt) return excerpt;
  const names = message.parts.flatMap((part) =>
    part.type === 'files' ? part.attachments.map((file) => file.name) : [],
  );
  return toExcerpt(names.length > 0 ? listNames(names) : '');
}
