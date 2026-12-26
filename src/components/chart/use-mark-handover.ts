'use client';

import { type RefCallback, type RefObject, useLayoutEffect, useRef } from 'react';
import { getComposedActiveElement, isFocusLost } from '../../utils/focus-target.js';
import { isElement } from '../../utils/is-element.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';

const readCoordinate = (mark: Element) => Number(mark.getAttribute('data-coordinate'));
const isAlongY = (mark: Element) => mark.getAttribute('data-axis') === 'y';

/** The next mark of the plot along the axis of the one that left, else the previous, else the plot. */
function findNextMark(plot: HTMLElement | null | undefined, left: Element) {
  const marks = Array.from(plot?.querySelectorAll<SVGGElement>('g[data-mark-id]') ?? [])
    .filter((mark) => isAlongY(mark) === isAlongY(left))
    .sort((a, b) => readCoordinate(a) - readCoordinate(b));
  const at = readCoordinate(left);
  return marks.find((mark) => readCoordinate(mark) >= at) ?? marks.at(-1) ?? plot;
}

/** A ref for the movable marks of a linked plot: one that leaves with focus hands it on. */
export function useMarkHandover(): RefCallback<SVGGElement> {
  return useFocusHandover((parent, left) =>
    findNextMark(parent?.closest<HTMLElement>('.ui-chart__viewport'), left),
  );
}

/**
 * Hands focus on when the mark a plot's menu opened on is removed from that menu, which would
 * otherwise return it to the missing mark. Returns the function that notes where the menu opens.
 */
export function useMenuMarkHandover(plotRef: RefObject<HTMLElement | null>) {
  const opened = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const plot = plotRef.current;
    const mark = opened.current;
    if (!plot || !mark || mark.isConnected) return;
    opened.current = null;
    const root = plot.getRootNode();
    // Focus the reader has taken elsewhere since the menu closed stays there.
    if (isFocusLost(root) || getComposedActiveElement(root)?.closest('[role="menu"]')) {
      findNextMark(plot, mark)?.focus();
    }
  });
  return (target: EventTarget) => {
    opened.current = isElement(target) ? target.closest('g[data-mark-id]') : null;
  };
}
