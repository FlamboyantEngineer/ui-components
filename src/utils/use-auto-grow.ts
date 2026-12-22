'use client';

import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { clamp } from './clamp.js';
import { listenFontsLoaded } from './listen-fonts-loaded.js';
import { type LineBox, readLineBox } from './read-line-box.js';
import { useElementSize } from './use-element-size.js';

export interface AutoGrowOptions {
  /** The rows the text area shows at least. Defaults to one. */
  minRows: number | undefined;
  /** The rows it grows to at most before it scrolls. Defaults to no limit. */
  maxRows: number | undefined;
  /** The text, which it measures again whenever it changes. */
  value: string;
}

/** The nearest box around `area` that a minimum height holds: past `display: contents` and inline boxes. */
function findSlot(area: HTMLTextAreaElement, view: Window): HTMLElement | null {
  let slot = area.parentElement;
  while (slot) {
    const { display } = view.getComputedStyle(slot);
    if (display !== 'contents' && display !== 'inline') return slot;
    slot = slot.parentElement;
  }
  return null;
}

/**
 * Runs `measure` while the box around `area` keeps its current height, so emptying the text area
 * to measure it never gives its neighbours its room for a moment: a scroll region beside it would
 * clamp its scroll position to that larger viewport and stay off its end once the room is back.
 * The box gets back its own inline minimum, and that minimum's priority, afterwards.
 */
function holdingSlot(area: HTMLTextAreaElement, measure: () => void) {
  const view = area.ownerDocument.defaultView;
  const slot = view ? findSlot(area, view) : null;
  if (!view || !slot) {
    measure();
    return;
  }
  const { style } = slot;
  const before = style.getPropertyValue('min-height');
  const priority = style.getPropertyPriority('min-height');
  style.setProperty('min-height', view.getComputedStyle(slot).height, 'important');
  try {
    measure();
  } finally {
    style.setProperty('min-height', before, priority);
  }
}

/**
 * A height of `content` pixels plus the frame, written in the element's own lines where the browser
 * knows the unit, so it follows a new font size by itself; in pixels otherwise.
 */
function toHeight(area: HTMLTextAreaElement, content: number, box: LineBox): string {
  const view = area.ownerDocument.defaultView;
  const isMeasured = Number.parseFloat(view?.getComputedStyle(area).lineHeight ?? '') > 0;
  // oxlint-disable-next-line typescript/no-unnecessary-condition -- older browsers and jsdom have no CSS.supports
  if (!isMeasured || view?.CSS?.supports?.('height', '1lh') !== true) {
    return `${content + box.frame}px`;
  }
  const exact = content / box.lineHeight;
  const whole = Math.round(exact);
  // Part of a line is rounded up by less than a browser draws, never down: a box a fraction of a
  // pixel shorter than its text would scroll.
  const lines = Math.abs(exact - whole) < 1e-6 ? whole : exact + 0.004 / box.lineHeight;
  return box.frame > 0 ? `calc(${lines}lh + ${box.frame}px)` : `${lines}lh`;
}

/** Sets the text area's height to its text's, between the given rows, in its own line height. */
function fitRows(area: HTMLTextAreaElement, minRows: number, maxRows: number) {
  const box = readLineBox(area);
  if (!box) return;
  const { lineHeight, padding } = box;
  holdingSlot(area, () => {
    area.style.height = '0px';
    const content = clamp(area.scrollHeight - padding, minRows * lineHeight, maxRows * lineHeight);
    area.style.height = toHeight(area, content, box);
  });
}

/** Whether a text area grows with its text: when either row limit is set. */
export function isAutoGrowing({ minRows, maxRows }: Pick<AutoGrowOptions, 'minRows' | 'maxRows'>) {
  return minRows !== undefined || maxRows !== undefined;
}

/**
 * Grows a text area with its text between `minRows` and `maxRows` (one row and no limit by default),
 * when either is set. Past `maxRows` the text area scrolls. A new width (a stylesheet that loads
 * late, a resized container), a new font size or fonts that finish loading wrap the text anew, so it
 * measures again.
 * The height it writes is its own while it grows: once neither limit is set, or the hook unmounts,
 * the text area gets back the inline height it had before, so the stylesheet (or the caller's
 * height) sizes it again. While it measures, the box around the text area keeps its height, so a
 * neighbour (a transcript above a composer) never gets its room, nor scrolls, for a moment.
 */
export function useAutoGrow(area: RefObject<HTMLTextAreaElement | null>, options: AutoGrowOptions) {
  const { minRows, maxRows, value } = options;
  const isEnabled = isAutoGrowing(options);
  const size = useElementSize(area, { enabled: isEnabled });
  const width = size?.width;
  const height = size?.height;
  const lineHeight = useRef(0);
  useLayoutEffect(() => {
    const element = area.current;
    if (!isEnabled || !element) return undefined;
    const before = element.style.height;
    return () => {
      element.style.height = before;
    };
  }, [area, isEnabled]);
  useLayoutEffect(() => {
    if (!isEnabled || !area.current) return;
    fitRows(area.current, minRows ?? 1, maxRows ?? Infinity);
    lineHeight.current = readLineBox(area.current)?.lineHeight ?? 0;
  }, [area, isEnabled, minRows, maxRows, value, width]);
  // A height in lines changes with the font size; the text may then wrap on other words. A height
  // that changes at the same line height is this hook's own, or the reader dragging the corner.
  useLayoutEffect(() => {
    const element = area.current;
    const next = isEnabled && element ? readLineBox(element)?.lineHeight : undefined;
    if (!element || next === undefined || next === lineHeight.current) return;
    lineHeight.current = next;
    fitRows(element, minRows ?? 1, maxRows ?? Infinity);
  }, [area, isEnabled, minRows, maxRows, height]);
  // A font that finishes loading re-wraps the text at the same width.
  useEffect(() => {
    const element = area.current;
    if (!isEnabled || !element) return undefined;
    return listenFontsLoaded(element, () => fitRows(element, minRows ?? 1, maxRows ?? Infinity));
  }, [area, isEnabled, minRows, maxRows]);
}
