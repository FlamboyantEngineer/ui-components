'use client';

import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { Orientation } from '../core/props.js';
import { clamp } from './clamp.js';
import { isElement } from './is-element.js';
import { observeViewport, type ViewportObserver } from './observe-viewport.js';
import { getOwnerWindow } from './owner-window.js';
import { useLatest } from './use-latest.js';
import { useTargetElement } from './use-target-element.js';
import { toWheelPixels } from './wheel-scroll.js';

/** Whether content is hidden past each edge of a scrolling strip, including a partly visible item. */
export interface ScrollStripOverflow {
  start: boolean;
  end: boolean;
}

export interface ScrollStripOptions {
  /** The strip's scrolling axis. A horizontal strip also scrolls with the vertical wheel. */
  orientation?: Orientation | undefined;
  /** Called after wheel input scrolled the strip. */
  onWheelScroll?: (() => void) | undefined;
  /** False leaves the wheel alone, for a strip that already takes it. Defaults to true. */
  wheel?: boolean | undefined;
}

export interface ScrollStripState {
  overflow: ScrollStripOverflow;
  /** Schedules a fresh measurement; call it from the strip's scroll handler and after content changes. */
  syncOverflow: () => void;
}

/** Fraction of the visible width a page scroll moves a strip. */
const pageFraction = 0.8;

// Popups opened inside a strip scroll themselves, so their wheel input is left alone.
const popupSelector = '[role="menu"], [role="listbox"], [role="dialog"]';

/** Whether wheel input reached the strip itself rather than a modified wheel or a popup inside it. */
function isStripWheel(strip: HTMLElement, event: WheelEvent): boolean {
  if (event.ctrlKey || event.metaKey) return false;
  const path = event.composedPath();
  const index = path.indexOf(strip);
  if (index < 0) return false;
  return !path.slice(0, index).some((node) => isElement(node) && node.matches(popupSelector));
}

/**
 * What wheel input does to the strip along its dominant axis: `null` when the strip has no wheel
 * travel to own (no delta, or nothing overflows), else the clamped next scroll position, which is
 * the current one at the bound the wheel pushes toward.
 */
function resolveWheelScrollPosition(strip: HTMLElement, event: WheelEvent): number | null {
  const isHorizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
  const step = toWheelPixels(event, { width: strip.clientWidth, height: strip.clientWidth });
  const delta = isHorizontal ? step.x : step.y;
  const range = Math.max(0, strip.scrollWidth - strip.clientWidth);
  if (delta === 0 || range === 0) return null;
  // Right-to-left scroll positions run from 0 down to -range. Horizontal travel is physical and
  // keeps its sign; vertical travel means "toward the inline end", which is leftward there.
  const rtl = getOwnerWindow(strip).getComputedStyle(strip).direction === 'rtl';
  const next = strip.scrollLeft + (rtl && !isHorizontal ? -delta : delta);
  return rtl ? clamp(next, -range, 0) : clamp(next, 0, range);
}

/**
 * Lets the vertical wheel scroll a horizontal strip. An overflowing strip owns the wheel under the
 * pointer, at its bounds too, so the page never scrolls behind it; a strip that fits leaves it.
 */
export function useWheelScrolling(
  stripRef: RefObject<HTMLElement | null>,
  horizontal: boolean,
  onWheelScroll?: () => void,
): void {
  const strip = useTargetElement(stripRef);
  const latest = useLatest(onWheelScroll);
  useLayoutEffect(() => {
    if (!strip || !horizontal) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (!isStripWheel(strip, event)) return;
      const next = resolveWheelScrollPosition(strip, event);
      if (next === null) return;
      event.preventDefault();
      if (next === strip.scrollLeft) return;
      strip.scrollLeft = next;
      latest.current?.();
    };
    strip.addEventListener('wheel', onWheel, { capture: true, passive: false });
    return () => strip.removeEventListener('wheel', onWheel, { capture: true });
  }, [strip, horizontal, latest]);
}

/**
 * Scrolls a strip to a physical `scrollLeft`. `auto` follows the stylesheet's `scroll-behavior`;
 * `instant` skips any smooth scrolling, for focus that must land at once.
 */
export function scrollStripTo(strip: HTMLElement, left: number, behavior: ScrollBehavior): void {
  if (typeof strip.scrollTo === 'function') strip.scrollTo({ left, behavior });
  else strip.scrollLeft = left;
}

/**
 * Scrolls a horizontal strip by most of its visible width toward its `start` or `end` edge, as a
 * scroll button does. Right-to-left strips (`rtl`, from the locale) scroll with negative offsets.
 */
export function scrollStripPage(
  strip: HTMLElement,
  { edge, rtl }: { edge: 'start' | 'end'; rtl: boolean },
): void {
  const step = Math.max(1, strip.clientWidth * pageFraction);
  const range = Math.max(0, strip.scrollWidth - strip.clientWidth);
  const position = Math.abs(strip.scrollLeft) + (edge === 'end' ? step : -step);
  const next = clamp(position, 0, range);
  scrollStripTo(strip, rtl ? -next : next, 'auto');
}

/**
 * Tracks whether a scrolling strip (a row of tabs or tools) hides content past either edge, so the
 * stylesheet can draw a fade there, and lets the vertical wheel scroll a horizontal strip, which keeps
 * the wheel from the page while it overflows, at its bounds too. Scrolling
 * stays free: no snapping, paging or stepper buttons. Measurements coalesce to one read per animation
 * frame and resync when the strip or its children resize and when children mount or unmount. A strip
 * that mounts after the first render, or is replaced, is followed too. Right-to-left strips report
 * and scroll from their inline start.
 */
export function useScrollStripOverflow(
  stripRef: RefObject<HTMLElement | null>,
  { orientation = 'horizontal', onWheelScroll, wheel = true }: ScrollStripOptions = {},
): ScrollStripState {
  const horizontal = orientation === 'horizontal';
  useWheelScrolling(stripRef, horizontal && wheel, onWheelScroll);
  const strip = useTargetElement(stripRef);
  const observer = useRef<ViewportObserver | null>(null);
  const [overflow, setOverflow] = useState<ScrollStripOverflow>({ start: false, end: false });
  useLayoutEffect(() => {
    if (!strip) return undefined;
    const measure = () => {
      const position = Math.abs(horizontal ? strip.scrollLeft : strip.scrollTop);
      const visible = horizontal ? strip.clientWidth : strip.clientHeight;
      const total = horizontal ? strip.scrollWidth : strip.scrollHeight;
      const start = position > 1;
      const end = position + visible < total - 1;
      setOverflow((current) =>
        current.start === start && current.end === end ? current : { start, end },
      );
    };
    const current = observeViewport(strip, getOwnerWindow(strip), { measure });
    observer.current = current;
    return () => {
      current.disconnect();
      observer.current = null;
    };
  }, [strip, horizontal]);
  const syncOverflow = useCallback(() => observer.current?.schedule(), []);
  return { overflow, syncOverflow };
}
