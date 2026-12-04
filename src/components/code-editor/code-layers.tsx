import type { ReactNode } from 'react';
import type { FieldSeverity } from '../field/field.js';
import type { CodeChunk } from './code-chunks.js';
import { codeEditorHooks as hooks } from './code-editor-hooks.js';
import type { CodeLine, CodeLineDecorations } from './code-lines.js';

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

/** What the highlighted copy draws: the source's lines, in chunks, and their decorations. */
export interface CodeHighlightModel {
  lines: readonly CodeLine[];
  chunks: readonly CodeChunk[];
  /** The keys of the chunks drawn line by line with their tokens; the others are plain text. */
  drawn: ReadonlySet<number>;
  /** By line key, at offsets from the line's start. */
  decorations: ReadonlyMap<number, CodeLineDecorations>;
}

interface CodeDiagnosticsProps {
  id: string;
  diagnostics: readonly CodeDiagnostic[];
}

function formatLocation({ line, column }: CodeDiagnostic): string {
  if (line === undefined) return '';
  return column === undefined ? `${line} ` : `${line}:${column} `;
}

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
