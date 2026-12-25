'use client';

import { type RefObject, useEffect } from 'react';
import { measureScale } from '../../utils/element-scale.js';
import { observeSizes } from '../../utils/observe-changes.js';

/** The heights, in the scroll area's own pixels, that rows sticking at each edge of the scroll area cover. */
interface CoveredEdges {
  start: number;
  end: number;
}

const uncovered: CoveredEdges = { start: 0, end: 0 };

function isSticky(element: Element | null | undefined): element is HTMLElement {
  const view = element?.ownerDocument.defaultView;
  return !!element && !!view && view.getComputedStyle(element).position === 'sticky';
}

/** The height of a section that sticks: a static table's own, or React Aria's wrapper around it. */
function stuckHeight(section: Element | null): number {
  const stuck = [section, section?.parentElement].find(isSticky);
  return stuck ? stuck.getBoundingClientRect().height : 0;
}

/**
 * What the sticky header and summary, and the rows pinned beside them, cover of the scroll area at
 * each edge. Only what the stylesheet makes stick counts, so a header that scrolls away covers
 * nothing.
 */
function measureCoveredEdges(scroller: HTMLElement): CoveredEdges {
  const grid = scroller.querySelector('.ui-table__grid');
  if (!grid) return uncovered;
  let start = stuckHeight(grid.querySelector('.ui-table__header'));
  let end = stuckHeight(grid.querySelector('.ui-table__footer'));
  for (const row of grid.querySelectorAll(
    ':scope > .ui-table__body > .ui-table__row[data-pinned]',
  )) {
    if (!isSticky(row)) continue;
    const { height } = row.getBoundingClientRect();
    if (row.getAttribute('data-pinned') === 'top') start += height;
    else end += height;
  }
  // Rects are in viewport pixels, which an ancestor scale makes more or less than the area's own.
  const scale = measureScale(scroller).y;
  return { start: Math.ceil(start / scale), end: Math.ceil(end / scale) };
}

/** Writes the covered heights on the scroll area, where they change. */
function publishCoveredEdges(scroller: HTMLElement) {
  const { start, end } = measureCoveredEdges(scroller);
  for (const [property, value] of [
    ['--ui-table-covered-start', start],
    ['--ui-table-covered-end', end],
  ] as const) {
    const text = `${String(value)}px`;
    if (scroller.style.getPropertyValue(property) !== text)
      scroller.style.setProperty(property, text);
  }
}

/** Events after which the covered heights are read again: a key or a focus move reveals a row. */
const REMEASURES = ['keydown', 'focusin'] as const;

/**
 * Publishes on the scroll area the heights its sticky header, summary and pinned rows cover at its
 * start and end (`--ui-table-covered-start`, `--ui-table-covered-end`), so the stylesheet can set
 * them as the area's scroll padding: every reveal, the browser's and React Aria's, then stops a
 * focused row clear of them instead of under them (UIC-TABLE-7.2). They are read when the grid,
 * the header or the summary changes size, and before each key and focus move inside the area
 * (capturing, so before the grid reveals the row), and written to the element itself, so reading
 * them renders nothing. React draws no style of its own on the area.
 */
export function useCoveredEdges(scrollRef: RefObject<HTMLElement | null>, mode: string) {
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return undefined;
    const measure = () => publishCoveredEdges(scroller);
    measure();
    const grid = scroller.querySelector('.ui-table__grid');
    const sections = grid?.querySelectorAll('.ui-table__header, .ui-table__footer') ?? [];
    const stop = observeSizes(grid ? [grid, ...sections] : [], measure);
    for (const type of REMEASURES) scroller.addEventListener(type, measure, { capture: true });
    return () => {
      stop();
      for (const type of REMEASURES) scroller.removeEventListener(type, measure, { capture: true });
    };
  }, [scrollRef, mode]);
}
