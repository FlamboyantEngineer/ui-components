// Where the blocks of a Markdown text end, for inline math, which stays inside one block
// (UIC-COMMENT-THREAD-3.7).

import {
  interruptsParagraph,
  isBlank,
  isTableStart,
  readAtxHeading,
  readListMarker,
  readSetextLevel,
  stripIndent,
} from '../markdown/markdown-lines.js';

/** A `|` between table cells. One without whitespace around it may belong to math (`|x|`). */
const cellEnd = /(?<=\s)\|(?=\s|$)/g;

/** Whether a line starts a block, or an item of a list at any depth. */
function startsBlock(line: string, next: string | undefined): boolean {
  const text = stripIndent(line);
  return (
    readListMarker(text) !== null ||
    readSetextLevel(text) !== null ||
    interruptsParagraph(text, next)
  );
}

/**
 * The places in `text` that inline math cannot run across, in order: the end of a line that the
 * next block, list item or table row follows, and the `|` between two table cells. Blank lines are
 * not among them. It reads each line once.
 */
export function findBlockEnds(text: string): number[] {
  const lines = text.split('\n');
  // A table or heading in a quote is read past the quote's markers.
  const contents = lines.map((line) => line.replace(/^[ \t>]+/, ''));
  const ends: number[] = [];
  let start = 0;
  let isTable = false;
  for (const [index, line] of lines.entries()) {
    const content = contents[index] ?? '';
    const below = contents[index + 1];
    isTable =
      isTableStart(content, below) ||
      (isTable && !isBlank(content) && !interruptsParagraph(content, below));
    if (isTable) {
      for (const cell of line.matchAll(cellEnd)) ends.push(start + cell.index);
    }
    const next = lines[index + 1];
    if (next !== undefined) {
      const isEnd =
        isTable || readAtxHeading(content) !== null || startsBlock(next, contents[index + 2]);
      if (isEnd) ends.push(start + line.length);
    }
    start += line.length + 1;
  }
  return ends;
}
