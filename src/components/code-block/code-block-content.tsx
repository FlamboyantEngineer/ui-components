'use client';

// The preformatted content of a code block: highlighted tokens, or terminal lines whose commands
// follow a prompt, each line numbered on request (specs/CODE-BLOCK.md).

import { type CSSProperties, memo, type ReactNode, useMemo, useState } from 'react';
import { createHooks, measuredProperty } from '../../core/hooks.js';
import { requireDefined } from '../../utils/require-defined.js';
import { type ChunkWindow, useChunkWindow } from '../../utils/use-chunk-window.js';
import type { CodeToken, CodeTokenizer } from '../code-editor/code-editor.js';
import { readsLocally } from '../code-editor/code-languages.js';
import { createCodeLineCache } from '../code-editor/code-line-cache.js';
import type { CodeLine as CodeLineRecord } from '../code-editor/code-lines.js';
import { TextMatch } from '../text-match/text-match.js';

/** One line of a terminal block: a command typed after the prompt, or output. */
export interface TerminalLine {
  kind: 'command' | 'output';
  /** The original line break when it was CRLF. Other lines use the usual LF separator. */
  lineBreak?: '\r\n' | undefined;
  /** The line without its prompt. */
  text: string;
  /**
   * A command line that continues the command above it, which ended in a line continuation (an
   * odd number of backslashes): drawn without a prompt and copied as written.
   */
  isContinuation?: boolean | undefined;
}

/** Whether a command's line ends in a line continuation: an odd run of backslashes at its end. */
function endsInContinuation(text: string): boolean {
  // Counted back from the end, so a long run of backslashes elsewhere costs nothing.
  let run = 0;
  while (text[text.length - 1 - run] === '\\') run += 1;
  return run % 2 === 1;
}

export const codeBlockHooks = createHooks(
  'code-block',
  [
    'header',
    'title',
    'actions',
    'apply',
    'copy',
    'code',
    'token',
    'line',
    'line-number',
    'prompt',
    'chunk',
    'window',
    'footer',
  ],
  {
    root: 'code-block',
    header: 'code-block-header',
    title: 'code-block-title',
    actions: 'code-block-actions',
    copy: 'code-block-copy-button',
    code: 'code-block-code',
    line: 'code-block-line',
    footer: 'code-block-footer',
  },
);

const hooks = codeBlockHooks;

/**
 * Reads terminal lines: a line that is the prompt, or starts with it and a space, is a command, and
 * so is each line after a command line ending in a line continuation. Here-documents and open
 * quotes are not followed: their lines read as output.
 */
export function splitTerminalLines(code: string, prompt: string): TerminalLine[] {
  let continues = false;
  return code.split('\n').map((part, index, parts): TerminalLine => {
    const hasCrlf = index < parts.length - 1 && part.endsWith('\r');
    const line = hasCrlf ? part.slice(0, -1) : part;
    const read: TerminalLine = continues
      ? { kind: 'command', text: line, isContinuation: true }
      : line === prompt
        ? { kind: 'command', text: '' }
        : line.startsWith(`${prompt} `)
          ? { kind: 'command', text: line.slice(prompt.length + 1) }
          : { kind: 'output', text: line };
    if (hasCrlf) read.lineBreak = '\r\n';
    continues = read.kind === 'command' && endsInContinuation(read.text);
    return read;
  });
}

/** What Copy and Apply use: a terminal block's commands without their prompts, or else the code. */
export function readCodeBlockValue(code: string, commands: readonly TerminalLine[]): string {
  if (commands.length === 0) return code;
  return commands
    .map((line, index) => line.text + (index < commands.length - 1 ? (line.lineBreak ?? '\n') : ''))
    .join('');
}

/**
 * The lines that get a number: every line, except the empty one after a final line break, which
 * would number a row that shows nothing.
 */
export function countNumberedLines(lineCount: number, code: string): number {
  return lineCount > 1 && code.endsWith('\n') ? lineCount - 1 : lineCount;
}

function Tokens({ tokens }: { tokens: readonly CodeToken[] }) {
  return tokens.map(({ text, type }, index) =>
    type ? (
      <span key={index} {...hooks.slot('token', { token: type })}>
        <TextMatch>{text}</TextMatch>
      </span>
    ) : (
      <TextMatch key={index}>{text}</TextMatch>
    ),
  );
}

interface LineProps {
  /** The line's number, drawn by the stylesheet from `data-line-number`; none without numbers. */
  number: number | null;
  kind?: TerminalLine['kind'] | undefined;
  /** The line break after this line, kept inside it so a line can be a block. */
  lineBreak: string;
  children: ReactNode;
}

/** A line's number: an empty decoration, so it never reaches the text, a selection or Copy. */
export function LineNumber({ number }: { number: number | null }) {
  if (number === null) return null;
  return <span {...hooks.slot('line-number')} data-line-number={number} aria-hidden="true" />;
}

function Line({ number, kind, lineBreak, children }: LineProps) {
  return (
    <span {...hooks.slot('line', { kind })}>
      <LineNumber number={number} />
      {children}
      {lineBreak}
    </span>
  );
}

/** The numbered lines: how many, from the first, and the first one's number. */
export interface NumberedLines {
  readonly count: number;
  readonly first: number;
}

/** The number the first line shows: a whole number from 1. */
export function readFirstLineNumber(value: number | undefined): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : 1;
}

/** The digit count of the highest line number, from which the stylesheet sizes the gutter. */
export function readGutterStyle(numbered: NumberedLines | null): CSSProperties | undefined {
  if (numbered === null) return undefined;
  const highest = numbered.first + numbered.count - 1;
  return measuredProperty('code-block-line-number-digits', String(String(highest).length));
}

/** The number of the line at `index`, or none past the numbered lines or without numbers. */
function readLineNumber(index: number, numbered: NumberedLines | null) {
  return numbered !== null && index < numbered.count ? numbered.first + index : null;
}

interface CodeTokensProps {
  code: string;
  tokenize?: CodeTokenizer | undefined;
  /** The lines to number, from the first; `null` renders one run without lines. */
  numbered: NumberedLines | null;
}

interface CodeLineProps {
  line: CodeLineRecord;
  /** The line's number; `undefined` draws the line's tokens without a line wrapper. */
  number: number | null | undefined;
  lineBreak: string;
}

/**
 * One line of code. Its record stays the same object while its text and tokens stay, so a block
 * that grows, such as one still streaming, draws only the lines that changed.
 */
const CodeLine = /* @__PURE__ */ memo(function CodeLine({
  line,
  number,
  lineBreak,
}: CodeLineProps) {
  if (number === undefined) {
    return (
      <>
        <Tokens tokens={line.tokens} />
        {lineBreak}
      </>
    );
  }
  return (
    <Line number={number} lineBreak={lineBreak}>
      <Tokens tokens={line.tokens} />
    </Line>
  );
});

/** How many lines a code text holds: one more than its line breaks. */
export function countLines(code: string): number {
  let count = 1;
  for (let at = code.indexOf('\n'); at !== -1; at = code.indexOf('\n', at + 1)) count += 1;
  return count;
}

/** The last line the drawn chunks reach, so the tokens are read only as far as they draw. */
function lastDrawnLine(window: ChunkWindow): number {
  let last = 0;
  for (let chunk = 0; chunk < window.count; chunk += 1) {
    if (window.isDrawn(chunk)) last = window.rows(chunk).end;
  }
  return last;
}

/**
 * Lines a chunk at a time: a chunk near the view draws its lines, each other chunk stands in as
 * one `ui-code-block__window` span holding its lines' text, so the text, a selection and Copy
 * stay whole while a long block mounts a few chunks (UIC-CODE-BLOCK-1.8).
 */
function ChunkedLines({
  window,
  textOf,
  renderLine,
}: {
  window: ChunkWindow;
  textOf: (index: number) => string;
  renderLine: (index: number) => ReactNode;
}) {
  if (window.count === 1) {
    const { end } = window.rows(0);
    return Array.from({ length: end }, (_, index) => renderLine(index));
  }
  return Array.from({ length: window.count }, (_, chunk) => {
    const { start, end } = window.rows(chunk);
    const indices = Array.from({ length: end - start }, (_, offset) => start + offset);
    if (window.isDrawn(chunk)) {
      return (
        <span key={chunk} ref={window.watchChunk(chunk)} {...hooks.slot('chunk')}>
          {indices.map(renderLine)}
        </span>
      );
    }
    return (
      <span key={chunk} ref={window.watchChunk(chunk)} {...hooks.slot('window')}>
        {indices.map(textOf).join('')}
      </span>
    );
  });
}

export function CodeTokens({ code, tokenize, numbered }: CodeTokensProps) {
  const window = useChunkWindow({ rows: countLines(code) });
  // The editor's line cache tokenizes again only from the line above a change, and keeps the
  // records of the lines it did not change. A custom syntax rule can read far past its token, so
  // its tokens are checked against a whole reading on each change, as the editor does on a pause.
  const [cache] = useState(createCodeLineCache);
  const upTo = lastDrawnLine(window);
  const lines = useMemo(() => {
    const drawn = cache.update(code, tokenize, upTo);
    return readsLocally(tokenize) || !cache.verify() ? drawn : cache.update(code, tokenize, upTo);
  }, [cache, code, tokenize, upTo]);
  const lineBreak = (index: number) => (index < lines.length - 1 ? '\n' : '');
  return (
    <ChunkedLines
      window={window}
      textOf={(index) => `${lines[index]?.text ?? ''}${lineBreak(index)}`}
      renderLine={(index) => {
        const line = requireDefined(lines[index]);
        return (
          <CodeLine
            key={line.key}
            line={line}
            number={numbered === null ? undefined : readLineNumber(index, numbered)}
            lineBreak={lineBreak(index)}
          />
        );
      }}
    />
  );
}

interface TerminalLinesProps {
  lines: readonly TerminalLine[];
  prompt: string;
  /** The lines to number, from the first; `null` for none. */
  numbered: NumberedLines | null;
}

/** Terminal lines; the prompt is decoration, hidden from assistive technology and from Copy. */
export function TerminalLines({ lines, prompt, numbered }: TerminalLinesProps) {
  const window = useChunkWindow({ rows: lines.length });
  const lineBreak = (index: number, line: TerminalLine) =>
    index < lines.length - 1 ? (line.lineBreak ?? '\n') : '';
  return (
    <ChunkedLines
      window={window}
      textOf={(index) => {
        const line = requireDefined(lines[index]);
        return `${line.text}${lineBreak(index, line)}`;
      }}
      renderLine={(index) => {
        const line = requireDefined(lines[index]);
        return (
          <Line
            key={index}
            number={readLineNumber(index, numbered)}
            kind={line.kind}
            lineBreak={lineBreak(index, line)}
          >
            {line.kind === 'command' && !line.isContinuation ? (
              <span {...hooks.slot('prompt')} aria-hidden="true">
                {`${prompt} `}
              </span>
            ) : null}
            <TextMatch>{line.text}</TextMatch>
          </Line>
        );
      }}
    />
  );
}
