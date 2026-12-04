import { Fragment, memo, type ReactNode, type Ref } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import type { FieldSeverity } from '../field/field.js';
import { codeEditorHooks as hooks } from './code-editor-hooks.js';
import { type CodeLine, type CodeLineDecorations, noLineDecorations } from './code-lines.js';
import { type CodeSegment, splitSegments } from './code-segments.js';

/** A run of source text. `type` names its kind (`keyword`, `string`, …) for the stylesheet. */
export interface CodeToken {
  text: string;
  type?: string | null | undefined;
}

/** Splits source into tokens that cover it exactly, in order. */
export type CodeTokenizer = (source: string) => readonly CodeToken[];

/** A problem in the source, at a line and column counted from 1 when known. */
export interface CodeDiagnostic {
  message: string;
  line?: number | undefined;
  column?: number | undefined;
  /** Where the marked range ends, counted from 1 and exclusive. Defaults to `line`. */
  endLine?: number | undefined;
  /** Where the marked range ends, counted from 1 and exclusive. Without it the word at `column` is marked. */
  endColumn?: number | undefined;
  /** Defaults to `error`. */
  severity?: FieldSeverity | undefined;
}

/** What the highlighted copy draws: the source's lines and the decorations of those that have some. */
export interface CodeHighlightModel {
  lines: readonly CodeLine[];
  /** By line key, at offsets from the line's start. */
  decorations: ReadonlyMap<number, CodeLineDecorations>;
}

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

interface CodeGutterProps {
  measurement?: boolean | undefined;
  lines: readonly string[];
  /** The number of the first row. */
  firstLineNumber: number;
  /** The worst severity reported on each line, by line counted from 1 at the text's start. */
  severities: ReadonlyMap<number, FieldSeverity>;
  /** The input's text width, so each hidden line copy wraps where the input wraps. */
  textWidth: number | undefined;
  gutterRef: Ref<HTMLDivElement>;
}

interface CodeDiagnosticsProps {
  id: string;
  diagnostics: readonly CodeDiagnostic[];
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

function formatLocation({ line, column }: CodeDiagnostic): string {
  if (line === undefined) return '';
  return column === undefined ? `${line} ` : `${line}:${column} `;
}

/**
 * One line of the highlighted copy: its tokens cut at its decorations. It renders again only when
 * its tokens or its decorations change, so a key draws the lines it edited and a caret move the
 * lines whose bracket marks or caret marker moved.
 */
const CodeHighlightLine = memo(function CodeHighlightLine({
  tokens,
  decorations,
  caretRef,
}: CodeLineProps) {
  return splitSegments(tokens, decorations).map((segment, index) =>
    renderSegment(segment, index, caretRef),
  );
});

/**
 * The highlighted copy of the source behind the input, a line at a time. A final line break keeps
 * its last line as tall as the input's, so the two scroll to the same extent. It renders again
 * only when its lines or their decorations change, not for every render of the editor, such as a
 * hover tip moving.
 */
export const CodeHighlight = memo(function CodeHighlight({
  highlight,
  caretRef,
  highlightRef,
}: CodeHighlightProps) {
  const { lines, decorations } = highlight;
  return (
    <pre {...hooks.slot('highlight')} ref={highlightRef} aria-hidden="true">
      {lines.map((line) => (
        <div key={line.key}>
          <CodeHighlightLine
            tokens={line.tokens}
            decorations={decorations.get(line.key) ?? noLineDecorations}
            caretRef={caretRef}
          />
          {'\n'}
        </div>
      ))}
    </pre>
  );
});

/**
 * Line numbers beside the input. Each row holds a hidden copy of its line, so a wrapped line keeps
 * one number and the rows stay as tall as the lines they number. It renders again only when its
 * lines or marks change, not when the caret moves or a hover tip shows.
 */
export const CodeGutter = memo(function CodeGutter({
  lines,
  measurement,
  firstLineNumber,
  severities,
  textWidth,
  gutterRef,
}: CodeGutterProps) {
  return (
    <div
      {...hooks.slot('gutter', { measurement })}
      ref={gutterRef}
      aria-hidden="true"
      style={
        textWidth === undefined ? undefined : measuredProperty('code-editor-text-width', textWidth)
      }
    >
      {lines.map((line, index) => (
        <div key={index} {...hooks.slot('line', { severity: severities.get(index + 1) })}>
          <span {...hooks.slot('line-number')}>{index + firstLineNumber}</span>
          <span {...hooks.slot('line-text')}>{line || '​'}</span>
        </div>
      ))}
    </div>
  );
});

/** The worst severity on each line that a diagnostic points at. */
export function severitiesByLine(
  diagnostics: readonly CodeDiagnostic[],
): Map<number, FieldSeverity> {
  const lines = new Map<number, FieldSeverity>();
  for (const { line, severity = 'error' } of diagnostics) {
    if (line === undefined || lines.get(line) === 'error') continue;
    lines.set(line, severity);
  }
  return lines;
}

/** The diagnostics list. It stays in the document so new diagnostics are announced politely. */
export function CodeDiagnostics({ id, diagnostics }: CodeDiagnosticsProps): ReactNode {
  return (
    <ul {...hooks.slot('diagnostics')} id={id} aria-live="polite">
      {diagnostics.map((diagnostic, index) => (
        <li key={index} {...hooks.slot('diagnostic', { severity: diagnostic.severity ?? 'error' })}>
          {formatLocation(diagnostic)}
          {diagnostic.message}
        </li>
      ))}
    </ul>
  );
}
