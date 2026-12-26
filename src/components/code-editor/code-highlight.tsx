import { Fragment, memo, type ReactNode, type Ref } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import type { FieldSeverity } from '../field/field.js';
import type { CodeChunk } from './code-chunks.js';
import { codeEditorHooks as hooks } from './code-editor-hooks.js';
import type { CodeHighlightModel } from './code-layers.js';
import { type CodeLine, type CodeLineDecorations, noLineDecorations } from './code-lines.js';
import { type CodeSegment, splitSegments } from './code-segments.js';

interface CodeHighlightProps {
  highlight: CodeHighlightModel;
  /** The caret marker that anchors the completion list, drawn in the caret's line. */
  caretRef: Ref<HTMLSpanElement>;
  highlightRef: Ref<HTMLPreElement>;
}

interface CodeLineProps {
  tokens: CodeLine['tokens'];
  decorations: CodeLineDecorations;
  caretRef: Ref<HTMLSpanElement>;
}

interface CodeChunkProps {
  lines: readonly CodeLine[];
  isDrawn: boolean;
  decorations: ReadonlyMap<number, CodeLineDecorations>;
  caretRef: Ref<HTMLSpanElement>;
}

interface CodeGutterProps {
  measurement?: boolean | undefined;
  chunks: readonly CodeChunk[];
  drawn: ReadonlySet<number>;
  /** The height of each chunk the copy draws as plain text, by chunk key, which its gutter row keeps. */
  heights: ReadonlyMap<number, number>;
  /** The number of the first row. */
  firstLineNumber: number;
  /** The worst severity reported on each line, by line counted from 1 at the text's start. */
  severities: ReadonlyMap<number, FieldSeverity>;
  /** The input's text width, so each hidden line copy wraps where the input wraps. */
  textWidth: number | undefined;
  gutterRef: Ref<HTMLDivElement>;
}

function renderSegment(segment: CodeSegment | null, index: number, caretRef: Ref<HTMLSpanElement>) {
  if (segment === null) return <span key={index} {...hooks.slot('caret')} ref={caretRef} />;
  const { text, type, severity, match, bracket } = segment;
  let node: ReactNode = type ? <span {...hooks.slot('token', { token: type })}>{text}</span> : text;
  if (bracket)
    node = <span {...hooks.slot('bracket', { unmatched: bracket.isUnmatched })}>{node}</span>;
  if (match) node = <span {...hooks.slot('match', { current: match.isCurrent })}>{node}</span>;
  if (severity) node = <span {...hooks.slot('mark', { severity })}>{node}</span>;
  return <Fragment key={index}>{node}</Fragment>;
}

/**
 * One line of the highlighted copy, in its own block: its tokens cut at its decorations, then its
 * line break. It renders again only when its tokens or its decorations change, so a key draws the
 * lines it edited and a caret move the lines whose bracket marks or caret marker moved.
 */
const CodeHighlightLine = /* @__PURE__ */ memo(function CodeHighlightLine({
  tokens,
  decorations,
  caretRef,
}: CodeLineProps) {
  return (
    <div>
      {splitSegments(tokens, decorations).map((segment, index) =>
        renderSegment(segment, index, caretRef),
      )}
      {'\n'}
    </div>
  );
});

/** Whether a chunk draws the same: the same lines, drawn the same way, with the same decorations. */
function sameChunk(previous: CodeChunkProps, next: CodeChunkProps): boolean {
  if (previous.lines !== next.lines || previous.isDrawn !== next.isDrawn) return false;
  if (previous.caretRef !== next.caretRef) return false;
  if (!next.isDrawn || previous.decorations === next.decorations) return true;
  return next.lines.every(({ key }) => previous.decorations.get(key) === next.decorations.get(key));
}

/**
 * A chunk of lines in its own block: line by line with their tokens and decorations near the
 * viewport, or else its text as one plain run, which keeps the height the lines take but costs the
 * browser one text node. It renders again only when its lines or their decorations change, so a
 * key draws again only the chunk it edited and the chunks whose bracket marks or caret moved.
 */
const CodeHighlightChunk = /* @__PURE__ */ memo(function CodeHighlightChunk({
  lines,
  isDrawn,
  decorations,
  caretRef,
}: CodeChunkProps) {
  if (!isDrawn) return <div>{lines.map(({ text }) => `${text}\n`).join('')}</div>;
  return (
    <div>
      {lines.map((line) => (
        <CodeHighlightLine
          key={line.key}
          tokens={line.tokens}
          decorations={decorations.get(line.key) ?? noLineDecorations}
          caretRef={caretRef}
        />
      ))}
    </div>
  );
}, sameChunk);

/**
 * The highlighted copy of the source behind the input, in chunks of lines. Its text is the source
 * followed by one line break, so its last line is as tall as the input's and the two scroll to the
 * same extent. It renders again only when its lines, their decorations or the drawn chunks change,
 * not for every render of the editor, such as a hover tip moving.
 */
export const CodeHighlight = /* @__PURE__ */ memo(function CodeHighlight({
  highlight,
  caretRef,
  highlightRef,
}: CodeHighlightProps) {
  const { chunks, drawn, decorations } = highlight;
  return (
    <pre {...hooks.slot('highlight')} ref={highlightRef} aria-hidden="true">
      {chunks.map((chunk) => (
        <CodeHighlightChunk
          key={chunk.key}
          lines={chunk.lines}
          isDrawn={drawn.has(chunk.key)}
          decorations={decorations}
          caretRef={caretRef}
        />
      ))}
    </pre>
  );
});

interface CodeGutterChunkProps {
  chunk: CodeChunk;
  firstLineNumber: number;
  severities: ReadonlyMap<number, FieldSeverity>;
}

/** The gutter rows of a drawn chunk: each a number and a hidden copy of its line. */
const CodeGutterChunk = /* @__PURE__ */ memo(function CodeGutterChunk({
  chunk,
  firstLineNumber,
  severities,
}: CodeGutterChunkProps) {
  return (
    <div>
      {chunk.lines.map((line, index) => {
        const lineIndex = chunk.start + index;
        return (
          <div key={line.key} {...hooks.slot('line', { severity: severities.get(lineIndex + 1) })}>
            <span {...hooks.slot('line-number')}>{lineIndex + firstLineNumber}</span>
            <span {...hooks.slot('line-text')}>{line.text || '​'}</span>
          </div>
        );
      })}
    </div>
  );
});

/**
 * Line numbers beside the input. Each row of a drawn chunk holds a hidden copy of its line, so a
 * wrapped line keeps one number and the rows stay as tall as the lines they number; every other
 * chunk is a block as tall as the copy measured it. It renders again only when its chunks, their
 * heights or the marks change, not when the caret moves or a hover tip shows.
 */
export const CodeGutter = /* @__PURE__ */ memo(function CodeGutter({
  chunks,
  drawn,
  heights,
  measurement,
  firstLineNumber,
  severities,
  textWidth,
  gutterRef,
}: CodeGutterProps) {
  const last = chunks.at(-1);
  const lastNumber = firstLineNumber + (last ? last.start + last.lines.length - 1 : 0);
  return (
    <div
      {...hooks.slot('gutter', { measurement })}
      ref={gutterRef}
      aria-hidden="true"
      style={{
        ...(textWidth !== undefined && measuredProperty('code-editor-text-width', textWidth)),
        ...measuredProperty('code-editor-line-digits', String(String(lastNumber).length)),
      }}
    >
      {chunks.map((chunk) =>
        drawn.has(chunk.key) ? (
          <CodeGutterChunk
            key={chunk.key}
            chunk={chunk}
            firstLineNumber={firstLineNumber}
            severities={severities}
          />
        ) : (
          <div key={chunk.key} style={{ height: heights.get(chunk.key) }} />
        ),
      )}
    </div>
  );
});
