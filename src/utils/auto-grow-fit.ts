// Fits text areas to their text, reading the layout for all of them before writing to any.

import { clamp } from './clamp.js';
import { type LineBox, readLineBox } from './read-line-box.js';
import { requireDefined } from './require-defined.js';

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

/** A text area to fit to its text, between the given rows. */
export interface AutoGrowFit {
  area: HTMLTextAreaElement;
  minRows: number;
  maxRows: number;
  /** Told the border box's width the text was measured at. */
  onMeasured: (width: number) => void;
}

/** The unit an element's height is written in: its own lines where the browser knows the unit. */
function writesLines(area: HTMLElement, view: Window & typeof globalThis): boolean {
  const isMeasured = Number.parseFloat(view.getComputedStyle(area).lineHeight) > 0;
  return isMeasured && view.CSS?.supports?.('height', '1lh') === true;
}

/** What a text area's fit needs from the layout before anything is written; `null` in no window. */
function readFit(fit: AutoGrowFit) {
  const { area } = fit;
  const view = area.ownerDocument.defaultView;
  const box = readLineBox(area);
  if (!view || !box) return null;
  const slot = findSlot(area, view);
  const held = slot && {
    style: slot.style,
    before: slot.style.getPropertyValue('min-height'),
    priority: slot.style.getPropertyPriority('min-height'),
    height: view.getComputedStyle(slot).height,
  };
  return { ...fit, box, held, inLines: writesLines(area, view) };
}

/**
 * A height of `content` pixels plus the frame, in the element's own lines, so it follows a new font
 * size by itself, or in pixels where it cannot be.
 */
function toHeight(content: number, box: LineBox, inLines: boolean): string {
  if (!inLines) return `${content + box.frame}px`;
  const exact = content / box.lineHeight;
  const whole = Math.round(exact);
  // Part of a line is rounded up by less than a browser draws, never down: a box a fraction of a
  // pixel shorter than its text would scroll.
  const lines = Math.abs(exact - whole) < 1e-6 ? whole : exact + 0.004 / box.lineHeight;
  return box.frame > 0 ? `calc(${lines}lh + ${box.frame}px)` : `${lines}lh`;
}

/** The height of `rows` lines of `element` and its frame, or `null` in no window. */
export function rowsToHeight(element: HTMLElement, rows: number): string | null {
  const view = element.ownerDocument.defaultView;
  const box = readLineBox(element);
  return view && box && toHeight(rows * box.lineHeight, box, writesLines(element, view));
}

/**
 * Sets each text area's height to its text's, between its rows, in its own line height. Every read
 * of the layout comes before the writes that follow it, so any number of text areas costs two
 * layouts, not two each.
 *
 * The box around each text area keeps its current height meanwhile, so emptying the text area to
 * measure it never gives its neighbours its room for a moment: a scroll region beside it would
 * clamp its scroll position to that larger viewport and stay off its end once the room is back. The
 * box gets back its own inline minimum, and that minimum's priority, afterwards.
 */
export function fitAll(fits: readonly AutoGrowFit[]) {
  const ready = fits.flatMap((fit) => readFit(fit) ?? []);
  try {
    for (const { area, held } of ready) {
      held?.style.setProperty('min-height', held.height, 'important');
      area.style.height = '0px';
    }
    const contents = ready.map(({ area, onMeasured }) => {
      onMeasured(area.offsetWidth);
      return area.scrollHeight;
    });
    ready.forEach(({ area, box, minRows, maxRows, inLines }, index) => {
      const { lineHeight, padding } = box;
      const text = requireDefined(contents[index]) - padding;
      const content = clamp(text, minRows * lineHeight, maxRows * lineHeight);
      area.style.height = toHeight(content, box, inLines);
    });
  } finally {
    for (const { held } of ready) held?.style.setProperty('min-height', held.before, held.priority);
  }
}
