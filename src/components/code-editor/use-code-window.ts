'use client';

import { type RefObject, useCallback, useMemo, useRef, useState } from 'react';
import { measureScale } from '../../utils/element-scale.js';
import { chunkOfLine, type CodeChunk, largestChunk } from './code-chunks.js';

/** The chunks drawn line by line, by index, before the copy can be measured. */
const firstDrawn = { from: 0, to: 1 };

/** The indices of the chunks within a viewport of the visible part, and its setter. */
type DrawnRange = readonly [
  { from: number; to: number },
  (range: { from: number; to: number }) => void,
];

/** The range of chunks to draw, made before the lines so their tokens are read as far as it. */
export function useDrawnRange(): DrawnRange {
  return useState(firstDrawn);
}

/** The last line the drawn chunks can reach, since no chunk is longer than `largestChunk`. */
export function lastDrawnLine([range]: DrawnRange, caretLine: number | null): number {
  return Math.max(caretLine ?? 0, (range.to + 1) * largestChunk);
}

interface CodeWindowOptions {
  range: DrawnRange;
  input: RefObject<HTMLTextAreaElement | null>;
  highlight: RefObject<HTMLPreElement | null>;
  chunks: readonly CodeChunk[];
  /** The line of the completion caret, whose chunk is always drawn so the list has its anchor. */
  caretLine: number | null;
}

/** The chunks drawn line by line and the measured height of every chunk. */
export interface CodeWindow {
  drawn: ReadonlySet<number>;
  /** By chunk key, for the chunks not drawn, as the copy lays them out; the gutter keeps them. */
  heights: ReadonlyMap<number, number>;
  /** Measures the copy and moves the drawn chunks to the viewport, after a scroll or a change. */
  measure: () => void;
}

function sameHeights(a: ReadonlyMap<number, number>, b: ReadonlyMap<number, number>) {
  return a.size === b.size && [...a].every(([key, height]) => b.get(key) === height);
}

/**
 * The chunk indices within a viewport above and below the visible part of the copy, and every
 * chunk's height, in the copy's own pixels (which the scroll offsets count) under any ancestor
 * scale.
 */
function measureVisible(input: HTMLTextAreaElement, highlight: HTMLElement) {
  const viewport = input.clientHeight;
  // Nothing is laid out, as in a test document or a hidden editor: draw every chunk.
  if (viewport === 0) return { from: 0, to: Infinity, heights: null };
  const frame = highlight.getBoundingClientRect();
  const { y: scale } = measureScale(highlight);
  const top = input.scrollTop - viewport;
  const bottom = input.scrollTop + 2 * viewport;
  const heights = new Map<number, number>();
  let from = Infinity;
  let to = -1;
  [...highlight.children].forEach((child, index) => {
    const box = child.getBoundingClientRect();
    const start = (box.top - frame.top) / scale + highlight.scrollTop;
    const height = box.height / scale;
    heights.set(index, height);
    if (start + height >= top && start <= bottom) {
      from = Math.min(from, index);
      to = Math.max(to, index);
    }
  });
  return { from: Number.isFinite(from) ? from : 0, to: Math.max(to, 0), heights };
}

/**
 * Which chunks of the highlighted copy are drawn line by line: those within a viewport of the
 * visible part, and the completion caret's. The other chunks are plain text, whose heights the
 * copy lays out exactly as the input wraps them, and the gutter keeps those heights.
 */
export function useCodeWindow({
  range: [range, setRange],
  input,
  highlight,
  chunks,
  caretLine,
}: CodeWindowOptions): CodeWindow {
  const [heights, setHeights] = useState<ReadonlyMap<number, number>>(() => new Map());
  // What was measured last, so a measure that finds the same sets no state and renders nothing.
  const measured = useRef({ range, heights, wasLaidOut: false });
  const measure = useCallback(() => {
    const source = input.current;
    const copy = highlight.current;
    if (!source || !copy) return;
    const visible = measureVisible(source, copy);
    const last = measured.current;
    // An editor hidden after it was measured keeps its chunks, instead of drawing every one.
    if (!visible.heights && last.wasLaidOut) return;
    last.wasLaidOut = visible.heights !== null;
    if (last.range.from !== visible.from || last.range.to !== visible.to) {
      last.range = { from: visible.from, to: visible.to };
      setRange(last.range);
    }
    if (!visible.heights) return;
    // Only the chunks drawn as plain text need their heights: a drawn chunk's gutter rows take
    // theirs from its lines, so a line break in a drawn chunk changes nothing here.
    const byKey = new Map<number, number>();
    visible.heights.forEach((height, index) => {
      const chunk = chunks[index];
      if (chunk && (index < visible.from || index > visible.to)) byKey.set(chunk.key, height);
    });
    if (sameHeights(last.heights, byKey)) return;
    last.heights = byKey;
    setHeights(byKey);
  }, [input, highlight, chunks, setRange]);
  const caretChunk =
    caretLine === null ? null : (chunks[chunkOfLine(chunks, caretLine)]?.key ?? null);
  const keys = chunks
    .filter(
      (chunk, index) => (index >= range.from && index <= range.to) || chunk.key === caretChunk,
    )
    .map((chunk) => chunk.key)
    .join(' ');
  // One set while the same chunks are drawn, so the copy renders again only when they change.
  const drawn = useMemo(() => new Set(keys ? keys.split(' ').map(Number) : []), [keys]);
  return { drawn, heights, measure };
}
