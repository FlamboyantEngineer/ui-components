'use client';

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { isShallowEqual } from './is-shallow-equal.js';
import { useResizeObserver } from './use-resize-observer.js';
import { useTargetElement } from './use-target-element.js';

/**
 * The box `useElementSize` reports:
 * - `content-box`: the content rectangle (the default);
 * - `border-box`: the border box, inline size as width;
 * - `client`: `clientWidth` × `clientHeight`, the padding box without scrollbars, which also changes
 *   when a scrollbar appears or disappears;
 * - `scrollbar-free`: the content box as it would be with no scrollbar showing (the border box less
 *   borders and padding), which a scrollbar appearing or disappearing leaves unchanged, so content
 *   sized from it cannot bring on the scrollbar that would resize it.
 */
export type ElementSizeBox = 'content-box' | 'border-box' | 'client' | 'scrollbar-free';

export interface ElementSize {
  readonly width: number;
  readonly height: number;
}

export interface ElementSizeOptions {
  /** The box to measure. Defaults to `content-box`. */
  readonly box?: ElementSizeBox | undefined;
  /** Measure the element's parent instead. Defaults to false. */
  readonly parent?: boolean | undefined;
  /** False stops measuring and returns `null`. Defaults to true. */
  readonly enabled?: boolean | undefined;
}

/** An element, or a ref to one, followed to the element it holds after every commit. */
export type ElementSizeTarget = Element | RefObject<Element | null> | null | undefined;

function readBorderBox(entry: ResizeObserverEntry, element: Element): ElementSize {
  const border = entry.borderBoxSize?.[0];
  if (border) return { width: border.inlineSize, height: border.blockSize };
  const rect = element.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

/** The border box less the borders and padding: the content box with no scrollbar taking room. */
function readScrollbarFree(entry: ResizeObserverEntry, element: Element): ElementSize {
  const outer = readBorderBox(entry, element);
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  const sum = (...names: string[]) =>
    names.reduce(
      (total, name) => total + (Number.parseFloat(style?.getPropertyValue(name) ?? '') || 0),
      0,
    );
  return {
    width: Math.max(
      0,
      outer.width - sum('border-left-width', 'border-right-width', 'padding-left', 'padding-right'),
    ),
    height: Math.max(
      0,
      outer.height -
        sum('border-top-width', 'border-bottom-width', 'padding-top', 'padding-bottom'),
    ),
  };
}

function readSize(entry: ResizeObserverEntry, element: Element, box: ElementSizeBox): ElementSize {
  if (box === 'client') return { width: element.clientWidth, height: element.clientHeight };
  if (box === 'border-box') return readBorderBox(entry, element);
  if (box === 'scrollbar-free') return readScrollbarFree(entry, element);
  return { width: entry.contentRect.width, height: entry.contentRect.height };
}

/**
 * Whether a report comes from an element that draws no box: one taken out of the document, or
 * hidden with `display: none`. An element laid out at no size still draws one.
 */
export function isUndrawnReport({ target, contentRect }: ResizeObserverEntry): boolean {
  if (!target.isConnected) return true;
  const isEmpty = contentRect.width === 0 && contentRect.height === 0;
  return isEmpty && target.getClientRects().length === 0;
}

/**
 * The size of `target` (or its parent), or `null` before the first measurement, while disabled,
 * and in a window without `ResizeObserver`. The observer and animation frames come from the
 * element's own window. The first report applies at once; later reports coalesce to one update per
 * animation frame. An unchanged size keeps the previous object, so the result is a stable effect
 * dependency. An element that is removed or hidden keeps its last size. A replaced element, also one under the same ref, is measured from its first report.
 */
export function useElementSize(
  target: ElementSizeTarget,
  { box = 'content-box', parent = false, enabled = true }: ElementSizeOptions = {},
): ElementSize | null {
  const [size, setSize] = useState<ElementSize | null>(null);
  const onEntries = useRef<(entries: readonly ResizeObserverEntry[]) => void>(() => {});
  const lastEntry = useRef<ResizeObserverEntry | null>(null);
  const held = useTargetElement(target);
  const element = (parent ? held?.parentElement : held) ?? null;

  useLayoutEffect(() => {
    const view = element?.ownerDocument.defaultView;
    if (!enabled || !element || !view || typeof view.ResizeObserver !== 'function') {
      lastEntry.current = null;
      return undefined;
    }
    const commit = (next: ElementSize) =>
      setSize((current) => (isShallowEqual(current, next) ? current : next));
    let measured = false;
    let frame: number | null = null;
    let pending: ElementSize | null = null;
    onEntries.current = (entries) => {
      const entry = entries.at(-1);
      // It reports 0 by 0 while it is not drawn: keep the last size it had while it was.
      if (!entry || entry.target !== element || isUndrawnReport(entry)) return;
      lastEntry.current = entry;
      const next = readSize(entry, element, box);
      if (!measured || typeof view.requestAnimationFrame !== 'function') {
        measured = true;
        commit(next);
        return;
      }
      pending = next;
      frame ??= view.requestAnimationFrame(() => {
        frame = null;
        if (pending) commit(pending);
        pending = null;
      });
    };
    // Switching boxes may keep the existing observation: reread its last report at once.
    if (lastEntry.current?.target === element) onEntries.current([lastEntry.current]);
    return () => {
      onEntries.current = () => {};
      if (frame !== null) view.cancelAnimationFrame(frame);
      setSize(null);
    };
  }, [box, element, enabled]);

  // A client size changes with padding (border box) and with scrollbars (content box only); a
  // scrollbar-free size changes with padding alone, which only the content box reports.
  useResizeObserver(
    () => {
      const observed = enabled ? element : null;
      const both = box === 'client' || box === 'scrollbar-free';
      return [
        { element: observed, box: box === 'content-box' ? 'content-box' : 'border-box' },
        both ? { element: observed, box: 'content-box' } : null,
      ];
    },
    (entries) => onEntries.current(entries),
  );

  return enabled ? size : null;
}
