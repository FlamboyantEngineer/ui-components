'use client';

import { createElement, type ReactElement, type RefObject, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { getSegmenter } from '../../utils/intl-format.js';
import { isOverflowing } from '../../utils/is-overflowing.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { useLayoutChanges } from '../../utils/use-layout-changes.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import { useWidestTextWidth } from '../../utils/use-widest-text-width.js';

/**
 * How a label badge's label gives way when its room is too narrow: `dot` cuts it and, once even its
 * first letter and an ellipsis do not fit, draws the badge as a dot; `truncate` only cuts it; `wrap`
 * wraps it onto more lines and measures nothing.
 */
export type BadgeOverflow = 'dot' | 'truncate' | 'wrap';

const ELLIPSIS = '…';

/** The first user-perceived character of a text, so an accent or an emoji is not split. */
function firstGrapheme(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (typeof Intl.Segmenter !== 'function') return trimmed[Symbol.iterator]().next().value ?? '';
  return (
    getSegmenter(undefined, { granularity: 'grapheme' }).segment(trimmed).containing(0)?.segment ??
    ''
  );
}

/**
 * The width the label gets with the badge drawn whole. A collapsed badge is only its dot, so the
 * dot's state is lifted for one synchronous measurement and put back before anything paints.
 */
function measureOpenRoom(label: HTMLElement): number {
  const root = label.parentElement;
  const collapsed = root?.getAttribute('data-collapsed');
  if (!root || collapsed === null || collapsed === undefined) return label.clientWidth;
  root.removeAttribute('data-collapsed');
  const room = label.clientWidth;
  root.setAttribute('data-collapsed', collapsed);
  return room;
}

/**
 * Whether a cut label badge has collapsed to a dot: the room its label gets with the badge drawn
 * whole is narrower than the label's first letter followed by an ellipsis, measured in the label's
 * own font. It measures again when the label changes and when the badge's host or the host's
 * container resizes, so the badge opens again once the room comes back. `false` when no canvas can
 * measure the text, or before the first measurement.
 */
function useCutBadgeCollapse(labelRef: RefObject<HTMLElement | null>): boolean {
  const [text, setText] = useState('');
  const [isCollapsed, setCollapsed] = useState(false);
  const first = firstGrapheme(text);
  const minWidth = useWidestTextWidth(labelRef, first ? [first + ELLIPSIS] : []);
  /** Reads the label's text, then whether the whole badge's label still fits a letter and "…". */
  const update = () => {
    const label = labelRef.current;
    setText(label?.textContent ?? '');
    const fits = !label || !minWidth || measureOpenRoom(label) + 0.5 >= minWidth;
    setCollapsed(!fits);
  };
  useLayoutEffect(update);
  // A resize, a content change or a font load measures again, without a render of the badge.
  useLayoutChanges(labelRef, update);
  useResizeObserver(() => {
    const host = labelRef.current?.parentElement?.parentElement;
    return [host, host?.parentElement];
  }, update);
  return isCollapsed;
}

interface CutWatch {
  observer: ResizeObserver;
  onCut: Map<Element, () => void>;
}

/** One observer for every whole label in a window. */
const cutWatches = new WeakMap<Window, CutWatch>();

/**
 * Makes a window's shared observer. Its callback lives as long as the window, so it is made here,
 * where no label is in scope: a label in scope would be kept, with the whole screen it was in.
 */
function createCutWatch(view: ReturnType<typeof getOwnerWindow>): CutWatch {
  const onCut = new Map<Element, () => void>();
  const observer = new view.ResizeObserver((entries) => {
    const cut = entries
      .filter((entry) => isOverflowing(entry.target, 'horizontal'))
      .map((entry) => onCut.get(entry.target));
    // Before paint, so a badge too narrow for its letter never draws its cut label first.
    if (cut.length > 0) flushSync(() => cut.forEach((call) => call?.()));
  });
  return { observer, onCut };
}

/**
 * Calls `onCut` once the label's text no longer fits its box. One observer serves every badge of
 * the window, and its callback runs after layout, so a label that fits costs no measuring at all:
 * no layout read of its own, no canvas and no render. A label resizes when its text, its font or
 * its room changes, which is when it may become cut.
 */
function watchForCut(label: HTMLElement, onCut: () => void): () => void {
  const view = getOwnerWindow(label);
  const watch = cutWatches.get(view) ?? createCutWatch(view);
  cutWatches.set(view, watch);
  watch.onCut.set(label, onCut);
  watch.observer.observe(label);
  return () => {
    watch.onCut.delete(label);
    watch.observer.unobserve(label);
  };
}

/** Whether a label badge's label is cut, watched by the shared observer until it is. */
function useIsLabelCut(labelRef: RefObject<HTMLElement | null>, overflow: BadgeOverflow): boolean {
  const [isCut, setCut] = useState(false);
  const isWatched = overflow === 'dot' && !isCut;
  // Observing reads no layout; doing it before paint lets a badge that is cut at once collapse
  // before it is first drawn.
  useLayoutEffect(() => {
    const label = labelRef.current;
    if (!isWatched || !label || !('ResizeObserver' in getOwnerWindow(label))) return undefined;
    return watchForCut(label, () => setCut(true));
  }, [labelRef, isWatched]);
  return overflow === 'dot' && isCut;
}

/**
 * Measures whether a cut label badge collapses to a dot and reports it. Rendered only once the
 * label is cut, so a badge whose label fits mounts none of its observers.
 */
function CollapseWatch({
  labelRef,
  onCollapsedChange,
}: {
  labelRef: RefObject<HTMLElement | null>;
  onCollapsedChange: (isCollapsed: boolean) => void;
}) {
  const isCollapsed = useCutBadgeCollapse(labelRef);
  useLayoutEffect(() => {
    onCollapsedChange(isCollapsed);
  }, [isCollapsed, onCollapsedChange]);
  return null;
}

/** Whether the badge shows collapsed, and the element that watches its label while it can. */
interface BadgeCollapseState {
  isCollapsed: boolean;
  watch: ReactElement | null;
}

/**
 * Whether a label badge has collapsed to a dot, and the element that measures it: nothing while
 * its label fits (UIC-BADGE-1.10), `CollapseWatch` once it is cut. The badge renders the element.
 */
export function useBadgeCollapse(
  labelRef: RefObject<HTMLElement | null>,
  overflow: BadgeOverflow,
): BadgeCollapseState {
  const isCut = useIsLabelCut(labelRef, overflow);
  const [isCollapsed, setCollapsed] = useState(false);
  return {
    isCollapsed: isCut && isCollapsed,
    watch: isCut
      ? createElement(CollapseWatch, { labelRef, onCollapsedChange: setCollapsed })
      : null,
  };
}
