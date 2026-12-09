'use client';

import { type Ref, type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import { clamp } from '../../utils/clamp.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { measureInScroller } from '../../utils/scroll-geometry.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useResizeObserver } from '../../utils/use-resize-observer.js';
import { scrollStripTo } from '../../utils/use-scroll-strip-overflow.js';
import { TabsList, TabsTrigger } from '../tabs/tabs.js';
import { DockPanelFades, useDockPanelFades } from './dock-panel-fades.js';
import { dockPanelHooks as hooks } from './dock-panel-hooks.js';
import { dockPanelCountMax, type DockPanelLauncherPane } from './dock-panel-launchers.js';
import type { DockPanelFocus } from './use-dock-panel-focus.js';

interface DockPanelTabsProps {
  /** The panel's label, which names the tab list. */
  label: string;
  panes: readonly DockPanelLauncherPane[];
  focus: Pick<DockPanelFocus, 'setTabElement'>;
  /** The panel shows its tabs: it is expanded and docked. */
  isShown: boolean;
  /** Draws a fade over each edge that hides tabs. */
  showEdgeFades: boolean;
}

/** The width of the fade over each scrolling edge, which a revealed tab stays clear of. */
const edgeFadeSize = 26;

/**
 * Scrolls the list the least that shows the selected tab clear of the fades, if any part of it is
 * under one or outside the list. A tab wider than the room left aligns its start.
 */
function revealSelectedTab(list: HTMLElement, fadeSize: number) {
  const tab = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  const range = list.scrollWidth - list.clientWidth;
  if (!tab || range <= 0) return;
  const box = measureInScroller(tab, list);
  const position = list.scrollLeft;
  const start = position + fadeSize;
  const end = position + list.clientWidth - fadeSize;
  const rtl = getOwnerWindow(list).getComputedStyle(list).direction === 'rtl';
  const right = box.left + box.width;
  const alignLeft = box.left - fadeSize;
  const alignRight = right - list.clientWidth + fadeSize;
  let target = position;
  if (box.width > end - start) target = rtl ? alignRight : alignLeft;
  else if (box.left < start) target = alignLeft;
  else if (right > end) target = alignRight;
  const [min, max] = rtl ? [-range, 0] : [0, range];
  const next = clamp(target, min, max);
  // A reveal places the strip at once, whatever `scroll-behavior` the stylesheet gives it.
  if (next !== position) scrollStripTo(list, next, 'instant');
}

/**
 * Shows the selected tab clear of the fades whenever the list appears (the panel expands) and
 * whenever it resizes. Otherwise the reader's own scroll position stays, and the tab list itself
 * centres each newly selected tab.
 */
function useRevealSelectedTab(
  listRef: RefObject<HTMLElement | null>,
  isShown: boolean,
  fadeSize: number,
) {
  useLayoutEffect(() => {
    if (isShown && listRef.current) revealSelectedTab(listRef.current, fadeSize);
  }, [isShown, listRef, fadeSize]);
  useResizeObserver(
    () => (isShown && listRef.current ? [listRef.current] : []),
    () => {
      if (listRef.current) revealSelectedTab(listRef.current, fadeSize);
    },
  );
}

/**
 * The expanded panel's tabs: one horizontal strip of the panes' icons, labels and counts, which
 * scrolls freely (the wheel too), with a fade at each edge that hides tabs when asked. It stays
 * mounted while the panel is collapsed, hidden, so the tabs keep pairing with their panes.
 */
export function DockPanelTabs({ label, panes, focus, isShown, showEdgeFades }: DockPanelTabsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const edges = useDockPanelFades(listRef, 'horizontal', { wheel: false });
  useRevealSelectedTab(listRef, isShown, showEdgeFades ? edgeFadeSize : 0);
  return (
    <div {...hooks.slot('strip', { orientation: 'horizontal' })} hidden={!isShown}>
      <DockPanelTabList {...{ label, panes, focus }} listRef={listRef} />
      {showEdgeFades ? <DockPanelFades edges={edges.overflow} orientation="horizontal" /> : null}
    </div>
  );
}

/** A keyed tab owns its ref callback for as long as React renders that pane's tab. */
function DockPanelTab({
  pane,
  setTabElement,
}: {
  pane: DockPanelLauncherPane;
  setTabElement: DockPanelFocus['setTabElement'];
}) {
  const { id } = pane;
  const ref = useCallback(
    (node: HTMLDivElement | null) => setTabElement(id, node),
    [id, setTabElement],
  );
  return (
    <TabsTrigger
      id={id}
      ref={ref}
      icon={pane.icon}
      count={pane.count}
      countVariant={pane.countVariant}
      countMax={dockPanelCountMax}
      isDisabled={pane.isDisabled}
      {...hooks.slot('tab')}
    >
      {pane.label}
    </TabsTrigger>
  );
}

/**
 * The tab list alone, which is all React Aria's hidden render of the panel needs to collect the
 * tabs: the rest of the panel renders once, outside it.
 */
export function DockPanelTabList({
  label,
  panes,
  focus,
  listRef,
}: Omit<DockPanelTabsProps, 'isShown' | 'showEdgeFades'> & {
  listRef?: Ref<HTMLDivElement> | undefined;
}) {
  return (
    <TabsList
      ref={listRef}
      aria-label={label}
      overflow="scroll"
      // The panel draws its own fades around the strip.
      showEdgeFades={false}
      {...hooks.slot('tab-list')}
    >
      {panes.map((pane) => (
        <DockPanelTab
          key={toKeyIdentity(pane.id)}
          pane={pane}
          setTabElement={focus.setTabElement}
        />
      ))}
    </TabsList>
  );
}
