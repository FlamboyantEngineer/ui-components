'use client';

import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { useLatest } from '../../utils/use-latest.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import { createWheelStepCounter, isZoomWheel } from '../../utils/use-wheel-steps.js';
import { toWheelPixels } from '../../utils/wheel-scroll.js';
import { findNextZoomLevel } from '../zoom-control/zoom-control.js';
import {
  findLargestPage,
  type PdfSize,
  type PdfZoom,
  resolveZoomLevels,
  resolveZoomPercent,
  toCssScale,
} from './pdf-zoom.js';
import type { PdfPagesController } from './use-pdf-pages.js';

interface UsePdfZoomOptions {
  /** The zoom the caller holds (controlled). */
  zoom?: PdfZoom | undefined;
  defaultZoom: PdfZoom;
  zoomLevels?: readonly number[] | undefined;
  /** Page sizes in points; a fit holds for the largest. */
  sizes: readonly PdfSize[];
  scrollerRef: RefObject<HTMLElement | null>;
  /** The page column, whose padding a fit leaves free. */
  pagesRef: RefObject<HTMLElement | null>;
  pages: Pick<PdfPagesController, 'captureAnchor' | 'restoreAnchor'>;
  onZoomChange?: ((zoom: PdfZoom, percent: number) => void) | undefined;
}

export interface PdfZoomState {
  /** The requested zoom: a percentage or a fit mode. */
  zoom: PdfZoom;
  /** The applied zoom in percent. */
  percent: number;
  /** The resolved zoom ladder used by every zoom gesture. */
  levels: readonly number[];
  /** CSS pixels per point at the applied zoom. */
  scale: number;
  setZoom: (zoom: PdfZoom) => void;
}

const sumPixels = (...values: string[]) =>
  values.reduce((total, value) => total + (Number.parseFloat(value) || 0), 0);

function measurePadding(element: HTMLElement | null): PdfSize {
  if (!element) return { width: 0, height: 0 };
  const style = getOwnerWindow(element).getComputedStyle(element);
  return {
    width: sumPixels(style.paddingLeft, style.paddingRight),
    height: sumPixels(style.paddingTop, style.paddingBottom),
  };
}

/** The space the page column offers a page: the scroller's client box less the column's padding. */
function useAvailableSize(
  scrollerRef: RefObject<HTMLElement | null>,
  pagesRef: RefObject<HTMLElement | null>,
): PdfSize | null {
  const [available, setAvailable] = useState<PdfSize | null>(null);
  const measure = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.clientWidth === 0) return;
    const inset = measurePadding(pagesRef.current);
    const width = scroller.clientWidth - inset.width;
    const height = scroller.clientHeight - inset.height;
    setAvailable((previous) =>
      previous?.width === width && previous.height === height ? previous : { width, height },
    );
  }, [pagesRef, scrollerRef]);
  useResizeObserver([scrollerRef], measure);
  return available;
}

/** Ctrl or Command with the wheel steps the zoom instead of zooming the whole page. */
function useWheelZoom(
  scrollerRef: RefObject<HTMLElement | null>,
  percent: number,
  { setZoom, levels }: Pick<PdfZoomState, 'setZoom' | 'levels'>,
) {
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    // React registers wheel listeners as passive, so only a native listener can prevent the
    // browser's own zoom.
    // A trackpad pinch sends many small deltas: they add up to whole steps, one level each.
    const count = createWheelStepCounter();
    const onWheel = (event: WheelEvent) => {
      if (!isZoomWheel(event)) return;
      event.preventDefault();
      const { y } = toWheelPixels(event, { width: scroller.clientWidth, height: 400 });
      if (y === 0) return;
      // A wheel that counts in lines or pages, as some mice do, steps once per event.
      const direction = event.deltaMode === 0 ? count(y) : y < 0 ? 1 : -1;
      if (direction === null) return;
      const level = findNextZoomLevel(levels, percent, direction);
      if (level !== undefined) setZoom(level);
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [percent, scrollerRef, setZoom, levels]);
}

interface ZoomReport {
  /** Reports a zoom the reader asked for, every time, even one the host declined before. */
  request: (zoom: PdfZoom, percent: number) => void;
  /** Reports the applied zoom once each, when a resize or the host changed it. */
  follow: (zoom: PdfZoom, percent: number) => void;
}

/**
 * Reports zoom changes to the host. A request always reaches it, so a host that declined one hears
 * it again when the reader repeats it; the applied zoom is reported only when it differs from the
 * last report, so a request the host takes is not reported twice.
 */
function useZoomReport(onZoomChange: UsePdfZoomOptions['onZoomChange']): ZoomReport {
  const latest = useLatest(onZoomChange);
  const reported = useRef<{ zoom: PdfZoom; percent: number } | null>(null);
  return useMemo(() => {
    const request = (zoom: PdfZoom, percent: number) => {
      reported.current = { zoom, percent };
      latest.current?.(zoom, percent);
    };
    const follow = (zoom: PdfZoom, percent: number) => {
      const last = reported.current;
      if (last && Object.is(last.zoom, zoom) && Object.is(last.percent, percent)) return;
      request(zoom, percent);
    };
    return { request, follow };
  }, [latest]);
}

/**
 * The viewer's zoom: a percentage or a fit mode, resolved against the page column's size whenever it
 * changes, with the reader's place kept across every change.
 */
export function usePdfZoom(options: UsePdfZoomOptions): PdfZoomState {
  const { defaultZoom, sizes, scrollerRef, pagesRef, pages } = options;
  const { captureAnchor, restoreAnchor } = pages;
  const available = useAvailableSize(scrollerRef, pagesRef);
  const largest = useMemo(() => findLargestPage(sizes), [sizes]);
  const levels = resolveZoomLevels(options.zoomLevels);
  const { request, follow } = useZoomReport(options.onZoomChange);
  const resolve = (next: PdfZoom) =>
    resolveZoomPercent({ zoom: next, page: largest, available, zoomLevels: levels });
  const [zoom, setZoomState] = useControllableState(options.zoom, defaultZoom, (next) =>
    request(next, resolve(next)),
  );
  const percent = resolve(zoom);
  const scale = toCssScale(percent);
  const latestSet = useLatest(setZoomState);

  const setZoom = useCallback(
    (next: PdfZoom) => {
      captureAnchor();
      latestSet.current(next);
    },
    [captureAnchor, latestSet],
  );
  useWheelZoom(scrollerRef, percent, { setZoom, levels });
  useLayoutEffect(() => restoreAnchor(), [scale, restoreAnchor]);
  // A fit mode's percent follows the page column; the change is reported once the page is known.
  useEffect(() => {
    if (largest) follow(zoom, percent);
  }, [largest, zoom, percent, follow]);

  return { zoom, percent, scale, setZoom, levels };
}
