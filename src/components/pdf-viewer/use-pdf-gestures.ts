'use client';

import { type MouseEvent, type RefObject, useCallback, useEffect, useRef } from 'react';
import { isInteractiveTarget } from '../../utils/is-interactive-target.js';
import { useLatest } from '../../utils/use-latest.js';
import {
  locateEvent,
  locateSelection,
  type PdfPagePoint,
  type PdfSelection,
  readSelectedRange,
} from './page-geometry.js';
import type { PdfTextContent, PdfViewport } from './pdf-engine.js';
import type { LoadedPdf } from './use-pdf-document.js';

interface UsePdfGesturesOptions<V extends PdfViewport, C extends PdfTextContent> {
  /** The open document as the reader turned it. */
  view: LoadedPdf<V, C> | null;
  /** CSS pixels per point. */
  scale: number;
  scrollerRef: RefObject<HTMLElement | null>;
  elements: RefObject<ReadonlyMap<number, HTMLElement>>;
  onPageClick?: ((target: PdfPagePoint<V>) => void) | undefined;
  onSelectionChange?: ((selection: PdfSelection<V> | null) => void) | undefined;
}

/** How long a touch selection rests before it is reported: its handles send no pointer event. */
const restDelay = 300;

function toSelectionKey(selection: PdfSelection | null): string {
  if (!selection) return '';
  const { pageIndex, text, rect } = selection;
  return [pageIndex, rect.left, rect.top, rect.width, rect.height, text].join(' ');
}

/**
 * Reports each finished selection inside the viewer (on pointer and key release) and its end, once
 * per change. Watching the release rather than every `selectionchange` reports a drag once. The
 * browser takes a touch over to select text, so a touch selection is finished once it rests.
 */
function useSelectionReport<V extends PdfViewport, C extends PdfTextContent>(
  latest: RefObject<UsePdfGesturesOptions<V, C>>,
  scrollerRef: RefObject<HTMLElement | null>,
) {
  const reported = useRef('');
  const report = useCallback(
    (selection: PdfSelection<V> | null) => {
      const key = toSelectionKey(selection);
      if (key === reported.current) return;
      reported.current = key;
      latest.current.onSelectionChange?.(selection);
    },
    [latest],
  );
  const readSelection = useCallback((): PdfSelection<V> | null => {
    const { view, scale, scrollerRef, elements } = latest.current;
    const scroller = scrollerRef.current;
    const selected = scroller ? readSelectedRange(scroller) : null;
    return selected && locateSelection(selected, { view, elements: elements.current, scale });
  }, [latest]);
  useEffect(() => {
    const document = scrollerRef.current?.ownerDocument;
    if (!document) return undefined;
    let isPressed = false;
    let isTouch = false;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const reportSettled = () => {
      if (latest.current.onSelectionChange) report(readSelection());
    };
    const waitForRest = () => {
      clearTimeout(rest);
      if (isTouch && !isPressed) rest = setTimeout(reportSettled, restDelay);
    };
    const onPress = (event: PointerEvent) => {
      isPressed = true;
      isTouch = event.pointerType === 'touch';
      clearTimeout(rest);
    };
    const onRelease = () => {
      isPressed = false;
      reportSettled();
    };
    const onCancel = () => {
      isPressed = false;
      waitForRest();
    };
    // A selection that ends without a release here, cleared by a click or a script, ends now.
    const onChange = () => {
      if (reported.current && !readSelection()) report(null);
      waitForRest();
    };
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('pointercancel', onCancel, true);
    document.addEventListener('pointerup', onRelease);
    document.addEventListener('keyup', reportSettled);
    document.addEventListener('selectionchange', onChange);
    return () => {
      clearTimeout(rest);
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('pointercancel', onCancel, true);
      document.removeEventListener('pointerup', onRelease);
      document.removeEventListener('keyup', reportSettled);
      document.removeEventListener('selectionchange', onChange);
    };
  }, [latest, readSelection, report, scrollerRef]);
  return report;
}

/**
 * The reader's primary gestures on the pages, for the caller to act on: a primary click on a page
 * and a finished text selection. Neither is ever prevented: a click that a link, control or the
 * caller's own handler took, or that ended a selection, is not reported.
 */
export function usePdfGestures<V extends PdfViewport, C extends PdfTextContent>(
  options: UsePdfGesturesOptions<V, C>,
) {
  const latest = useLatest(options);
  const reportSelection = useSelectionReport(latest, options.scrollerRef);
  const document = options.view?.document;
  useEffect(() => () => reportSelection(null), [document, reportSelection]);
  const onClick = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      const { view, scale, scrollerRef, elements, onPageClick } = latest.current;
      const scroller = scrollerRef.current;
      if (!onPageClick || !scroller || event.button !== 0 || event.defaultPrevented) return;
      if (readSelectedRange(scroller)) return;
      const located = locateEvent(event, { view, elements: elements.current, scale });
      if (located && !isInteractiveTarget(event.target, located.page)) onPageClick(located.point);
    },
    [latest],
  );
  return { onClick };
}
