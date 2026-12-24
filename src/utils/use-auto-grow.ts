'use client';

import { type RefObject, useCallback, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { AutoGrowBatchContext } from './auto-grow-batch.js';
import { fitAll } from './auto-grow-fit.js';
import { listenFontsLoaded } from './listen-fonts-loaded.js';
import { readLineBox } from './read-line-box.js';
import { useElementSize } from './use-element-size.js';

export interface AutoGrowOptions {
  /** The rows the text area shows at least. Defaults to one. */
  minRows: number | undefined;
  /** The rows it grows to at most before it scrolls. Defaults to no limit. */
  maxRows: number | undefined;
  /** The text, which it measures again whenever it changes. */
  value: string;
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
export function useAutoGrow(
  areaRef: RefObject<HTMLTextAreaElement | null>,
  options: AutoGrowOptions,
) {
  const { minRows, maxRows, value } = options;
  const isEnabled = isAutoGrowing(options);
  const size = useElementSize(areaRef, { enabled: isEnabled });
  const width = size?.width;
  const height = size?.height;
  const lineHeight = useRef(0);
  // The border box's width at the last measurement: a scrollbar, which the emptied text area may
  // show, does not change it.
  const fittedWidth = useRef<number | null>(null);
  const reportedWidth = useRef<number | undefined>(undefined);
  const batch = useContext(AutoGrowBatchContext);
  const fit = useCallback(() => {
    if (!areaRef.current) return;
    const onMeasured = (measured: number) => {
      fittedWidth.current = measured;
    };
    const next = { area: areaRef.current, minRows: minRows ?? 1, maxRows: maxRows ?? Infinity };
    lineHeight.current = readLineBox(areaRef.current)?.lineHeight ?? 0;
    if (batch) batch.add({ ...next, onMeasured });
    else fitAll([{ ...next, onMeasured }]);
  }, [areaRef, minRows, maxRows, batch]);
  useLayoutEffect(() => {
    const element = areaRef.current;
    if (!isEnabled || !element) return undefined;
    const before = element.style.height;
    return () => {
      element.style.height = before;
    };
  }, [areaRef, isEnabled]);
  useLayoutEffect(() => {
    if (isEnabled) fit();
  }, [isEnabled, fit, value]);
  useLayoutEffect(() => {
    const previous = reportedWidth.current;
    reportedWidth.current = width;
    if (!isEnabled || width === undefined || width === previous) return;
    // The first report comes just after the first measurement, mostly of the same width.
    if (previous === undefined && areaRef.current?.offsetWidth === fittedWidth.current) return;
    fit();
  }, [areaRef, isEnabled, fit, width]);
  // A height in lines changes with the font size; the text may then wrap on other words. A height
  // that changes at the same line height is this hook's own, or the reader dragging the corner.
  useLayoutEffect(() => {
    const element = areaRef.current;
    const next = isEnabled && element ? readLineBox(element)?.lineHeight : undefined;
    if (next === undefined || next === lineHeight.current) return;
    fit();
  }, [areaRef, isEnabled, fit, height]);
  // A font that finishes loading re-wraps the text at the same width.
  useEffect(() => {
    const element = areaRef.current;
    if (!isEnabled || !element) return undefined;
    return listenFontsLoaded(element, fit);
  }, [areaRef, isEnabled, fit]);
}
