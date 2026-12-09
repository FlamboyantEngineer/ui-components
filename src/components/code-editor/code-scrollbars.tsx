'use client';

import { type RefObject, useEffect } from 'react';
import { measureScale } from '../../utils/element-scale.js';
import {
  EditorScrollbars,
  type ScrollTrackMark,
  useEditorScrollbars,
} from '../scroll-region/scroll-region.js';
import { codeEditorHooks as hooks } from './code-editor-hooks.js';
import { measureRange, readCopyText } from './code-geometry.js';
import type { CodeDiagnostic } from './code-layers.js';
import { findLineStarts } from './find-line-starts.js';

interface CodeScrollbarsProps {
  input: RefObject<HTMLTextAreaElement | null>;
  highlight: RefObject<HTMLPreElement | null>;
  inputId: string;
  diagnostics: readonly CodeDiagnostic[];
  value: string;
  lineCount: number;
  wrap: string;
}

/**
 * Where each diagnostic's lines sit along the source, read from the highlighted copy, which lays
 * out every line, drawn or plain, as the text area wraps it.
 */
function measureMarks({
  input,
  highlight,
  diagnostics,
}: Pick<CodeScrollbarsProps, 'input' | 'highlight' | 'diagnostics'>): ScrollTrackMark[] {
  const viewport = input.current;
  const copy = highlight.current;
  if (!viewport || !copy) return [];
  const height = viewport.scrollHeight;
  if (height <= viewport.clientHeight) return [];
  const { value } = viewport;
  const starts = findLineStarts(value);
  const text = readCopyText(copy);
  const frame = copy.getBoundingClientRect();
  const scale = measureScale(copy);
  return diagnostics.flatMap((diagnostic) => {
    if (diagnostic.line === undefined) return [];
    const start = diagnostic.line - 1;
    const from = starts[start];
    if (from === undefined) return [];
    const end = Math.max(
      start,
      Math.min(starts.length - 1, (diagnostic.endLine ?? diagnostic.line) - 1),
    );
    // Through the line break that ends the last line, so an empty line has a box too.
    const to = (starts[end + 1] ?? value.length + 1) - 1;
    const box = measureRange(text, { start: from, end: to + 1 });
    if (!box) return [];
    const top = (box.top - frame.top) / scale.y - copy.clientTop + copy.scrollTop;
    return [
      {
        top: top / height,
        height: box.height / scale.y / height,
        severity: diagnostic.severity ?? 'error',
      },
    ];
  });
}

/** The editor's custom scrollbars share the native viewport, with diagnostics painted inside the vertical track. */
export function CodeScrollbars(props: CodeScrollbarsProps) {
  const { input, inputId, highlight, diagnostics, value, lineCount, wrap } = props;
  const scrollbars = useEditorScrollbars(input);
  const {
    updateMarks,
    measurement: { schedule },
  } = scrollbars;
  useEffect(() => schedule(), [schedule, value, wrap]);
  useEffect(() => {
    if (diagnostics.length === 0) {
      updateMarks([]);
      return undefined;
    }
    const update = () => updateMarks(measureMarks({ input, highlight, diagnostics }));
    update();
    // A line that wraps anew moves the marks after it without resizing the copy, so each chunk of
    // lines is watched; the chunks are watched again when lines are added or removed.
    // The observer comes from the window the editor is drawn in, which may not be the script's.
    const View = input.current?.ownerDocument.defaultView?.ResizeObserver;
    const observer = View ? new View(update) : null;
    if (input.current) observer?.observe(input.current);
    for (const chunk of highlight.current?.children ?? []) observer?.observe(chunk);
    return () => observer?.disconnect();
  }, [input, highlight, diagnostics, wrap, lineCount, updateMarks]);
  return <EditorScrollbars viewportId={inputId} hooks={hooks} scrollbars={scrollbars} horizontal />;
}
