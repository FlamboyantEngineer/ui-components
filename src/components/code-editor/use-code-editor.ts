'use client';

import {
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAnnouncement } from '../../utils/use-announcement.js';
import type { Completions, CompletionsModel } from '../completion-list/completion-list.js';
import type { CodeEdit } from './code-editing.js';
import { revealRange } from './code-geometry.js';
import { type CodeHoverModel, type MarkedDiagnostic, useCodeHover } from './code-hover.js';
import type { CodeDiagnostic, CodeHighlightModel, CodeTokenizer } from './code-layers.js';
import { createLineCodeMask } from './code-lines.js';
import {
  type BracketMatch,
  type CodeRange,
  createBracketMatcher,
  findDiagnosticRange,
} from './code-ranges.js';
import type { CodeDecorations } from './code-segments.js';
import { findLineStarts } from './find-line-starts.js';
import { type CodeCompletionsModel, useCodeCompletion } from './use-code-completion.js';
import { useCodeEdits } from './use-code-edits.js';
import { useCodeKeys } from './use-code-keys.js';
import { type CodeLines, useCodeLines } from './use-code-lines.js';
import { type CodeSearchModel, useCodeSearch } from './use-code-search.js';
import { type CodeSnippetSession, useCodeSnippet } from './use-code-snippet.js';
import { type CodeWindow, lastDrawnLine, useCodeWindow, useDrawnRange } from './use-code-window.js';

interface CodeLayers {
  input: RefObject<HTMLTextAreaElement | null>;
  highlight: RefObject<HTMLPreElement | null>;
  gutter: RefObject<HTMLDivElement | null>;
}

interface CodeEditorOptions {
  value: string;
  onChange?: ((value: string) => void) | undefined;
  tokenize?: CodeTokenizer | undefined;
  diagnostics: readonly CodeDiagnostic[];
  completions?: Completions | undefined;
  renderHover?: ((offset: number) => ReactNode) | undefined;
  /** Defaults to 2. */
  indent?: number | undefined;
  indentWithTab?: boolean | undefined;
  autoCloseBrackets?: boolean | undefined;
  allowsSearch?: boolean | undefined;
  /** `false` leaves Enter to the caller instead of breaking the line. */
  multiline: boolean;
  isLocked: boolean;
}

/** Everything the editor's parts draw from: layers, decorated text and the interaction models. */
export interface CodeEditorModel {
  layers: CodeLayers;
  /** The lines the highlighted copy draws and their decorations. */
  highlight: CodeHighlightModel;
  /** Which chunks of lines are drawn, and the heights the gutter keeps for the others. */
  window: CodeWindow;
  completion: CodeCompletionsModel;
  search: CodeSearchModel;
  hover: CodeHoverModel;
  snippet: CodeSnippetSession;
  /** The latest message read out after moving to a problem. */
  announcement: string;
  /** Records the caret for bracket matching; `null` while the text area has no focus. */
  setCaret: (caret: number | null) => void;
  /** Handles the editing keys; returns whether a key was used. */
  handleKeyDown: ReturnType<typeof useCodeKeys>;
  /** Makes an edit as one undo step of the text area, then selects the edit's selection. */
  applyEdit: (edit: CodeEdit) => void;
  /** Reports text changed in the editor, so a matching controlled update keeps inserted pairs. */
  onChange: (value: string) => void;
  /** Tab indents instead of moving focus. */
  indentWithTab: boolean;
}

/** Moves the text area's selection to the next or previous diagnostic after the caret. */
function findProblem(marked: readonly MarkedDiagnostic[], caret: number, delta: 1 | -1) {
  const sorted = [...marked].sort((a, b) => a.range.start - b.range.start);
  if (delta === 1) return sorted.find(({ range }) => range.start > caret) ?? sorted[0];
  return sorted.findLast(({ range }) => range.start < caret) ?? sorted.at(-1);
}

/** What the highlighted copy marks: problems, search matches, the caret's brackets and the list's caret. */
function toDecorations({
  marked,
  matches,
  current,
  bracket,
  caret,
}: {
  marked: readonly MarkedDiagnostic[];
  matches: CodeSearchModel['matches'];
  current: number;
  bracket: BracketMatch | null;
  caret: number | null;
}): CodeDecorations {
  const brackets = bracket ? [bracket.at, bracket.partner] : [];
  return {
    marks: marked.map(({ diagnostic, range }) => ({
      ...range,
      severity: diagnostic.severity ?? 'error',
    })),
    matches: matches.map((range, index) => ({ ...range, isCurrent: index === current })),
    brackets: brackets.flatMap((at) =>
      at === null ? [] : [{ start: at, end: at + 1, isUnmatched: bracket?.partner === null }],
    ),
    caret,
  };
}

/**
 * The lines, read as far as the chunks to draw reach, and the window that picks those chunks:
 * the ones near the viewport, and the completion caret's.
 */
function useDrawnLines(
  { value, tokenize }: CodeEditorOptions,
  { completion, layers }: { completion: CompletionsModel; layers: CodeLayers },
) {
  const range = useDrawnRange();
  const caretLine = caretLineOf(value, completion);
  const codeLines = useCodeLines(value, tokenize, lastDrawnLine(range, caretLine));
  const codeWindow = useCodeWindow({
    range,
    input: layers.input,
    highlight: layers.highlight,
    chunks: codeLines.chunks,
    caretLine,
  });
  return { codeLines, codeWindow };
}

/**
 * The decorations of the lines that have some. A line keeps its decorations while they stay, so a
 * render for anything else (the hover tip, a caret move without a bracket) draws no line again.
 */
function useHighlight(
  { cache, lines, chunks }: CodeLines,
  {
    marked,
    search,
    bracket,
    completion,
    drawn,
  }: {
    marked: readonly MarkedDiagnostic[];
    search: CodeSearchModel;
    bracket: BracketMatch | null;
    completion: CompletionsModel;
    drawn: ReadonlySet<number>;
  },
): CodeHighlightModel {
  const { matches, current } = search;
  const caret = completion.isOpen ? completion.caret : null;
  const decorations = useMemo(
    () => cache.decorate(lines, toDecorations({ marked, matches, current, bracket, caret })),
    [cache, lines, marked, matches, current, bracket, caret],
  );
  return useMemo(
    () => ({ lines, chunks, drawn, decorations }),
    [lines, chunks, drawn, decorations],
  );
}

/** The line the completion caret is on while the list is open. */
function caretLineOf(value: string, completion: CompletionsModel): number | null {
  if (!completion.isOpen || completion.caret === null) return null;
  let line = 0;
  for (
    let at = value.indexOf('\n');
    at !== -1 && at < completion.caret;
    at = value.indexOf('\n', at + 1)
  )
    line += 1;
  return line;
}

/** Moves the highlighted layer and the gutter to the input's scroll offset. */
export function alignLayers({ input, highlight, gutter }: CodeLayers) {
  const source = input.current;
  if (!source) return;
  if (highlight.current) {
    highlight.current.scrollTop = source.scrollTop;
    highlight.current.scrollLeft = source.scrollLeft;
  }
  if (gutter.current) gutter.current.scrollTop = source.scrollTop;
}

function useLayers(): CodeLayers {
  const input = useRef<HTMLTextAreaElement>(null);
  const highlight = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  return useMemo(() => ({ input, highlight, gutter }), []);
}

/**
 * The caret the text area reports, set only when it moves. The selection event after each key
 * reports the caret the text change already set; setting it again renders the whole editor anew.
 */
function useCaret() {
  const [caret, setState] = useState<number | null>(null);
  const last = useRef<number | null>(null);
  const setCaret = useCallback((next: number | null) => {
    if (last.current === next) return;
    last.current = next;
    setState(next);
  }, []);
  return [caret, setCaret] as const;
}

/** The marks of an editor without diagnostics, the same each render. */
const noMarks: readonly MarkedDiagnostic[] = [];

function useDecoratedText(options: CodeEditorOptions, caret: number | null, { lines }: CodeLines) {
  const { value, diagnostics } = options;
  const marked = useMemo(() => {
    if (diagnostics.length === 0) return noMarks;
    const starts = findLineStarts(value);
    return diagnostics.flatMap((diagnostic) => {
      const range = findDiagnosticRange(value, diagnostic, starts);
      return range ? [{ diagnostic, range }] : [];
    });
  }, [diagnostics, value]);
  const matchBracket = useMemo(
    () => createBracketMatcher(value, () => createLineCodeMask(lines)),
    [value, lines],
  );
  const bracket = useMemo(
    () => (caret === null ? null : matchBracket(caret)),
    [matchBracket, caret],
  );
  return { marked, bracket };
}

/** Scrolls the search's current match into view each time it moves. */
function useCurrentMatchInView(layers: CodeLayers, currentMatch: CodeRange | undefined) {
  useLayoutEffect(() => {
    const input = layers.input.current;
    const highlight = layers.highlight.current;
    if (!currentMatch || !input || !highlight) return;
    revealRange(input, highlight, currentMatch);
    alignLayers(layers);
  }, [layers, currentMatch]);
}

/** Identifies source updates that acknowledge an edit made in this editor. */
function useLocalCodeChange(value: string, onChange: CodeEditorOptions['onChange']) {
  const localValueRef = useRef(value);
  const reportChange = useCallback(
    (text: string) => {
      localValueRef.current = text;
      onChange?.(text);
    },
    [onChange],
  );
  return { localValueRef, reportChange };
}

/**
 * The state of a code editor: its layers, the decorated source (diagnostics, brackets, search
 * matches and the completion caret), completion, search, the hover tip and the editing keys.
 */
export function useCodeEditor(options: CodeEditorOptions): CodeEditorModel {
  const { value, onChange, isLocked } = options;
  const layers = useLayers();
  const { localValueRef, reportChange } = useLocalCodeChange(value, onChange);
  const applyEdit = useCodeEdits({
    inputRef: layers.input,
    value,
    onChange: reportChange,
    isLocked,
  });
  const snippet = useCodeSnippet(layers.input);
  const completion = useCodeCompletion({
    value,
    completions: options.completions,
    inputRef: layers.input,
    isLocked,
    applyEdit,
    snippet,
  });
  const search = useCodeSearch({ value, inputRef: layers.input, applyEdit });
  const [caret, setCaret] = useCaret();
  const [announcement, announce] = useAnnouncement();
  const { codeLines, codeWindow } = useDrawnLines(options, { completion, layers });
  const { marked, bracket } = useDecoratedText(options, caret, codeLines);
  const highlight = useHighlight(codeLines, {
    marked,
    search,
    bracket,
    completion,
    drawn: codeWindow.drawn,
  });
  const hover = useCodeHover({
    inputRef: layers.input,
    highlightRef: layers.highlight,
    marked,
    renderHover: options.renderHover,
    highlight,
  });
  useCurrentMatchInView(layers, search.matches[search.current]);
  const goToProblem = (delta: 1 | -1) => {
    const input = layers.input.current;
    const highlight = layers.highlight.current;
    const problem = input ? findProblem(marked, input.selectionStart, delta) : undefined;
    if (!input || !highlight || !problem) return false;
    input.setSelectionRange(problem.range.start, problem.range.end);
    revealRange(input, highlight, problem.range);
    alignLayers(layers);
    hover.showAt(problem.range);
    announce(problem.diagnostic.message);
    return true;
  };
  const handleKeyDown = useCodeKeys({
    inputRef: layers.input,
    value,
    localValueRef,
    applyEdit,
    indent: options.indent ?? 2,
    indentWithTab: Boolean(options.indentWithTab),
    autoCloseBrackets: Boolean(options.autoCloseBrackets),
    multiline: options.multiline,
    isLocked,
    onFind: options.allowsSearch ? search.open : undefined,
    onProblem: goToProblem,
  });
  return {
    layers,
    highlight,
    window: codeWindow,
    completion,
    search,
    hover,
    snippet,
    announcement,
    setCaret,
    handleKeyDown,
    applyEdit,
    onChange: reportChange,
    indentWithTab: Boolean(options.indentWithTab),
  };
}
