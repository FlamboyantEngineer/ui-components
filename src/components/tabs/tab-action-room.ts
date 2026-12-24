'use client';

import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { Key } from '../../core/props.js';
import { measureScale } from '../../utils/element-scale.js';
import {
  getStyle,
  measureContentBox,
  measureInlineChrome,
  measureOuterWidth,
  readPixels,
  tolerance,
} from '../../utils/overflow-measure.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import type { TabListPartsModel } from './tab-list-parts.js';
import { useElementMutations } from './use-element-mutations.js';

const roomMutations: MutationObserverInit = { childList: true, subtree: true, characterData: true };

interface ActionRoom {
  model: TabListPartsModel;
  list: HTMLElement;
  selectedKey: Key | null;
  widths: Map<string, number>;
  indicator: number;
  /** Viewport pixels per layout pixel of the bar, under any ancestor scale. */
  scale: number;
}

/** Cache intrinsic part widths before the overflow renderer removes any children. */
function rememberWidths({ model, list, widths, scale }: ActionRoom) {
  for (const id of widths.keys()) if (!model.byId.has(id)) widths.delete(id);
  if (list.children.length === model.parts.length) {
    model.parts.forEach((part, index) => {
      const element = list.children[index];
      if (element) widths.set(part.id, measureOuterWidth(element, scale));
    });
    return;
  }
  const actions = model.parts.filter((part) => part.kind === 'action');
  const rendered = [...list.children].filter((element) => element.matches('.ui-tabs__action'));
  if (rendered.length === actions.length) {
    actions.forEach((part, index) => {
      const element = rendered[index];
      if (element) widths.set(part.id, measureOuterWidth(element, scale));
    });
  }
}

/** A menu needs room for every action, its selected tab and the indicator. Otherwise scroll. */
function needsScroll(room: ActionRoom) {
  const { model, list, selectedKey, widths, indicator, scale } = room;
  rememberWidths(room);
  if (model.parts.some((part) => !widths.has(part.id))) return false;
  const bar = list.parentElement;
  if (!bar) return false;
  const barGap = readPixels(getStyle(bar)?.columnGap);
  const listStyle = getStyle(list);
  const gap = readPixels(listStyle?.columnGap);
  const fixed = [...bar.children].filter(
    (element) => element !== list && !element.matches('.ui-tabs__overflow'),
  );
  const available =
    measureContentBox(bar).width -
    measureInlineChrome(listStyle) -
    fixed.reduce((sum, element) => sum + measureOuterWidth(element, scale) + barGap, 0);
  const widthOf = (parts: typeof model.parts) =>
    parts.reduce((sum, part) => sum + (widths.get(part.id) ?? 0), 0) +
    Math.max(0, parts.length - 1) * gap;
  if (widthOf(model.parts) <= available + tolerance) return false;
  const required = model.parts.filter((part) => part.kind === 'action' || part.key === selectedKey);
  return widthOf(required) + indicator + barGap > available + tolerance;
}

/** Retain ordinary controls and a real selected tab even when a menu cannot physically fit. */
export function useTabActionScroll(
  listRef: RefObject<HTMLElement | null>,
  {
    model,
    selectedKey,
    enabled,
  }: { model: TabListPartsModel | null; selectedKey: Key | null; enabled: boolean },
): boolean {
  const [scroll, setScroll] = useState(false);
  const currentScroll = useRef(false);
  const widths = useRef(new Map<string, number>());
  const indicator = useRef(0);
  const measure = useCallback(() => {
    const list = listRef.current;
    if (!enabled || !model || !list?.parentElement) return;
    const scale = measureScale(list.parentElement).x;
    const more = list.parentElement.querySelector(':scope > .ui-tabs__overflow');
    if (more) indicator.current = measureOuterWidth(more, scale);
    const next = needsScroll({
      model,
      list,
      selectedKey,
      widths: widths.current,
      indicator: indicator.current,
      scale,
    });
    if (currentScroll.current !== next) {
      currentScroll.current = next;
      setScroll(next);
    }
  }, [listRef, model, selectedKey, enabled]);
  // A render that changes none of the parts or the selection measures nothing: the observers hear
  // what changes the list's room between renders.
  useLayoutEffect(measure, [measure]);
  useElementMutations(
    () => (enabled && model ? listRef.current?.parentElement : null),
    measure,
    roomMutations,
  );
  useResizeObserver(() => {
    const list = listRef.current;
    return enabled && model && list ? [list, list.parentElement, ...list.children] : [];
  }, measure);
  return enabled && model !== null && scroll;
}
