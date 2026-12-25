'use client';

import { type RefObject, useLayoutEffect } from 'react';
import { observeSizes } from '../../utils/observe-changes.js';
import { useLabelFold } from '../../utils/use-label-fold.js';
import { hasIcon, type IconSource } from '../icon/icon.js';
import { segmentedChoiceHooks as hooks } from './segmented-choice-hooks.js';

/** The width inside an element's padding, where its children lay out. */
function innerWidth(element: HTMLElement): number {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  const padding =
    Number.parseFloat(style?.paddingLeft ?? '0') + Number.parseFloat(style?.paddingRight ?? '0');
  return element.clientWidth - (Number.isFinite(padding) ? padding : 0);
}

/** The room the group has: its parent's inner width, or the group's own when it has no parent. */
function measureRoom(group: HTMLElement): number {
  return group.parentElement ? innerWidth(group.parentElement) : group.clientWidth;
}

/**
 * The width the group needs to show every label whole: its content width, plus what each label
 * cut short by an ellipsis lacks.
 */
function measureNeed(group: HTMLElement): number {
  const labels = group.querySelectorAll<HTMLElement>(`.${hooks.slotClass('label')}`);
  let lacking = 0;
  for (const label of labels) lacking += Math.max(0, label.scrollWidth - label.clientWidth);
  return Math.max(group.scrollWidth, group.clientWidth) + lacking;
}

/** What sets the labels' width while they are not drawn: what they say, and how large. */
function describeLabels(group: HTMLElement): string {
  const names = [...group.children].map((segment) => segment.getAttribute('aria-label'));
  const { size, sizing, spacing, variant } = group.dataset;
  const fontSize = group.ownerDocument.defaultView?.getComputedStyle(group).fontSize;
  return [fontSize, size, sizing, spacing, variant, group.textContent, ...names].join('\n');
}

/**
 * Whether a group with `iconOnly="auto"` shows only its icons now: once its labels need more width
 * than its parent gives it, and until they fit again (`useLabelFold`). It measures with every
 * render and at most once a frame when the group or its parent resizes. `isActive` false keeps the
 * labels and measures nothing.
 */
function useIconFallback(group: RefObject<HTMLElement | null>, isActive: boolean): boolean {
  const { isFolded, measure } = useLabelFold(group, {
    isActive,
    measureNeed,
    measureRoom,
    describe: describeLabels,
    findBox: (element) => element.parentElement,
  });
  // Options, counts and sizes change the labels' width with a render.
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const element = group.current;
    const view = element?.ownerDocument.defaultView;
    if (!element || !view || !isActive) return undefined;
    let frame = 0;
    const schedule = () => {
      if (frame === 0) {
        frame = view.requestAnimationFrame(() => {
          frame = 0;
          measure();
        });
      }
    };
    const { parentElement } = element;
    const stop = observeSizes(parentElement ? [element, parentElement] : [element], schedule);
    return () => {
      stop();
      if (frame !== 0) view.cancelAnimationFrame(frame);
    };
  }, [group, isActive, measure]);
  return isFolded;
}

/**
 * Whether the segments show only their icons: always with `iconOnly`, and with `iconOnly="auto"`
 * while the labels do not fit, when every option has an icon to show.
 */
export function useSegmentIcons(
  group: RefObject<HTMLElement | null>,
  iconOnly: boolean | 'auto',
  options: readonly { icon?: IconSource }[],
): boolean {
  const canFold = iconOnly === 'auto' && options.every((option) => hasIcon(option.icon));
  return useIconFallback(group, canFold) || iconOnly === true;
}
