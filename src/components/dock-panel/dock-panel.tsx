'use client';

import { type ReactNode, type Ref, useId, useMemo, useRef, useState } from 'react';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useIsHidden } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { readFiniteProp } from '../../utils/number-props.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Tabs } from '../tabs/tabs.js';
import { dockPanelHooks as hooks } from './dock-panel-hooks.js';
import {
  DockPanelLaunchers,
  type DockPanelOpenState,
  type DockPanelPosition,
  DockPanelToggle,
} from './dock-panel-launchers.js';
import {
  DockPanelPanes,
  DockPanelSeparator,
  type PaneEntry,
  readEnabledKeys,
  readPanes,
  useDockPanelBounds,
} from './dock-panel-parts.js';
import { DockPanelTabList, DockPanelTabs } from './dock-panel-tabs.js';
import { DockPanelUserMenuContext } from './dock-panel-user-menu.js';
import { type DockPanelFocus, useDockPanelFocus } from './use-dock-panel-focus.js';
import {
  type DockPanelHandle,
  type DockPanelState,
  useDockPanelOpenState,
  useDockPanelState,
} from './use-dock-panel-state.js';

export type { DockPanelPosition } from './dock-panel-launchers.js';
export type { DockPanelHandle } from './use-dock-panel-state.js';

export interface DockPanelProps extends RefProps<HTMLElement>, BaseProps {
  /** Names the panel region, its tabs, its launchers, its toggle and its separator. */
  label: string;
  /** The frame edge it sits against. Defaults to `end`. */
  position?: DockPanelPosition | undefined;
  /** The panes, as `DockPanelPane` elements. */
  children?: ReactNode;
  /** Opens, closes and selects panes in either layout. The root element stays on `ref`. */
  handleRef?: Ref<DockPanelHandle> | undefined;
  /** Content pinned after the scrolling launchers while the rail shows. */
  railFooter?: ReactNode;
  /**
   * The signed-in person's `DockPanelUserMenu`, at the panel's foot while expanded and at the end
   * of the collapsed rail, drawn compact there.
   */
  userMenu?: ReactNode;
  /**
   * A `DockPanelSegment` under the panes, above the user menu, while the panel is expanded and
   * docked, such as a `GitGraph`'s. It stays mounted while hidden.
   */
  segment?: ReactNode;
  /** The selected pane's `id` (controlled). It stays selected while the panel is collapsed. */
  selectedKey?: Key | undefined;
  /** The pane selected at first when uncontrolled. Defaults to the first enabled pane. */
  defaultSelectedKey?: Key | undefined;
  /** Receives the `id` of each newly selected pane. */
  onSelectionChange?: ((key: Key) => void) | undefined;
  /** Whether the selected pane shows (controlled); collapsed, only the launcher rail shows. */
  isExpanded?: boolean | undefined;
  /** Whether the panel starts expanded when uncontrolled. Defaults to `true`. */
  defaultExpanded?: boolean | undefined;
  /** Receives each expanded state requested while docked. */
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
  /** The expanded panel's size along its axis, in pixels (controlled). */
  size?: number | undefined;
  /** The size at first when uncontrolled. Defaults to 320. */
  defaultSize?: number | undefined;
  /** Receives the size a drag or a key step previews, at most once per animation frame. */
  onSizeChange?: ((size: number) => void) | undefined;
  /** Receives the final size once when a drag or a key step ends: the moment to save it. */
  onSizeChangeEnd?: ((size: number) => void) | undefined;
  /** A drag abandoned without an end: drop the sizes it previewed. */
  onSizeChangeCancel?: (() => void) | undefined;
  /** The smallest size, in pixels. Defaults to 200. */
  minSize?: number | undefined;
  /** The largest size, in pixels. Defaults to 640. */
  maxSize?: number | undefined;
  /** Pixels of the parent the panel always leaves to the content beside it, lowering `maxSize`. */
  minMainSize?: number | undefined;
  /** Restores and saves the uncontrolled selection, expanded state and size under this key. */
  persistKey?: string | undefined;
  /** Below this parent width, in pixels, the selected pane shows in a drawer over the page. */
  overlayBelow?: number | undefined;
  /**
   * Below this parent size along its axis, in pixels, the panel stays collapsed: its toggle,
   * launchers and separator are disabled, and its expanded state is kept, neither changed nor
   * reported, for when the room comes back.
   */
  collapseBelow?: number | undefined;
  /** Whether the collapsed panel keeps its separator, which a drag expands it by. Defaults to `true`. */
  resizableWhileCollapsed?: boolean | undefined;
  /** Draws a decorative fade over each edge of the tabs or launchers that hides some. Defaults to `false`. */
  showEdgeFades?: boolean | undefined;
}

/**
 * A launcher activation shows its pane: collapsed, it selects the pane, expands the panel and
 * hands focus to the pane's tab; as an overlay, it opens the drawer, or closes it on the open pane.
 */
function createLaunch(open: DockPanelOpenState, focus: DockPanelFocus) {
  return (key: Key) => {
    if (key === open.selectedKey && open.isOpen) return open.setOpen(false);
    focus.requestFocus(key);
    open.openPane(key);
  };
}

/** A key that changes each time the panel stops showing its pane, abandoning a drag then. */
function useCollapseKey(isShown: boolean, owner: WeakKey) {
  const [collapses, setCollapses] = useState({ count: 0, wasShown: isShown });
  if (collapses.wasShown !== isShown) {
    setCollapses({ count: collapses.count + (isShown ? 0 : 1), wasShown: isShown });
  }
  return useMemo(() => ({ owner, collapses: collapses.count }), [owner, collapses.count]);
}

interface DockPanelLayoutProps {
  label: string;
  position: DockPanelPosition;
  panes: readonly PaneEntry[];
  state: DockPanelState;
  focus: DockPanelFocus;
  open: DockPanelOpenState;
  isShown: boolean;
  isOverlay: boolean;
  isCollapseForced: boolean;
  railFooter?: ReactNode;
  userMenu?: ReactNode;
  segment?: ReactNode;
  panel: HTMLElement | null;
  resizableWhileCollapsed: boolean;
  bodyId: string;
  resetKey: object;
  minSize: number;
  maxSize: number;
  showEdgeFades: boolean;
  onResizingChange: (isResizing: boolean) => void;
}

interface DockPanelUserProps {
  menu: ReactNode;
  isCompact: boolean;
  /** The panel's root, which an open menu stays inside. */
  panel: HTMLElement | null;
  /** Expands the collapsed docked panel; absent while it cannot expand. */
  onExpand: (() => void) | undefined;
}

/**
 * The user menu at the panel's foot, which is the end of the rail while collapsed, where it draws
 * compact. It stays in one place in the tree, so its menu stays open while the panel expands.
 */
function DockPanelUser({ menu, isCompact, panel, onExpand }: DockPanelUserProps) {
  if (isEmptyNode(menu)) return null;
  return (
    <div {...hooks.slot('user', { compact: isCompact })}>
      <DockPanelUserMenuContext value={{ isCompact, panel, onExpand }}>
        {menu}
      </DockPanelUserMenuContext>
    </div>
  );
}

/**
 * The separator, the header (tabs, toggle and launchers) and the body. React Aria renders the
 * `Tabs` children once more, hidden, to collect the tabs; that render gets the tab list alone.
 */
function DockPanelLayout(props: DockPanelLayoutProps) {
  const { label, position, panes, state, focus, open, isShown, isOverlay, bodyId } = props;
  const { showEdgeFades, isCollapseForced } = props;
  const launchers = panes.map((pane) =>
    isCollapseForced ? { ...pane.launcher, isDisabled: true } : pane.launcher,
  );
  const hasSeparator =
    !isOverlay && !isCollapseForced && (isShown || props.resizableWhileCollapsed);
  // The tabs render from the props this render collects, refs included.
  if (useIsHidden()) return <DockPanelTabList {...{ label, focus }} panes={launchers} />;
  return (
    <>
      {!hasSeparator ? null : (
        <DockPanelSeparator
          {...{ label, position, state, bodyId }}
          {...{ minSize: props.minSize, maxSize: props.maxSize, resetKey: props.resetKey }}
          isCollapsed={!isShown}
          onResizingChange={props.onResizingChange}
        />
      )}
      <div
        {...hooks.slot('header', {
          orientation: isShown || position === 'bottom' ? 'horizontal' : 'vertical',
        })}
      >
        <DockPanelTabs {...{ label, focus, isShown, showEdgeFades }} panes={launchers} />
        <DockPanelToggle {...{ label, position, isOverlay, bodyId }} state={open} />
        {isShown ? null : (
          <DockPanelLaunchers
            {...{ label, position, isOverlay, bodyId, focus, showEdgeFades }}
            panes={launchers}
            state={open}
            onLaunch={createLaunch(open, focus)}
          />
        )}
        {isShown || isEmptyNode(props.railFooter) ? null : (
          <div {...hooks.slot('rail-footer')}>{props.railFooter}</div>
        )}
      </div>
      <DockPanelPanes {...{ bodyId, position, panes, isShown, isOverlay, open }} />
      {isEmptyNode(props.segment) ? null : (
        <div {...hooks.slot('segment')} hidden={!isShown}>
          {props.segment}
        </div>
      )}
      <DockPanelUser
        menu={props.userMenu}
        isCompact={!isShown}
        panel={props.panel}
        onExpand={isOverlay || isCollapseForced ? undefined : () => open.setOpen(true)}
      />
    </>
  );
}

/** The panel's sizes, a size that is not a number read as its default. */
function readSizes({ size, defaultSize, minSize, maxSize }: DockPanelProps) {
  return {
    size: size === undefined ? undefined : readFiniteProp(size, 320, 'DockPanel size'),
    defaultSize: readFiniteProp(defaultSize, 320, 'DockPanel defaultSize'),
    minSize: readFiniteProp(minSize, 200, 'DockPanel minSize'),
    maxSize: readFiniteProp(maxSize, 640, 'DockPanel maxSize'),
  };
}

/**
 * A panel against an edge of an application frame. Expanded, it shows one horizontal strip of
 * tabs, one per pane, beside a collapse button, above the selected pane; collapsed, a 40 pixel rail
 * of launchers (vertical labels beside a side edge) that expand it. A separator on its inner edge
 * resizes it, and expands it when dragged while collapsed unless `resizableWhileCollapsed` is
 * false. Panes stay mounted while hidden; below `overlayBelow` the selected pane opens in a drawer,
 * and below `collapseBelow` the panel stays collapsed. The selection, expanded state and size are
 * each controlled or held by the panel, which saves them under `persistKey`.
 */
export function DockPanel(props: DockPanelProps) {
  const {
    ref,
    label,
    position = 'end',
    children,
    railFooter,
    userMenu,
    segment,
    handleRef,
    defaultExpanded = true,
    resizableWhileCollapsed = true,
    showEdgeFades = false,
    className,
    id,
    ...rest
  } = props;
  const bodyId = `${useId()}-body`;
  const sizes = readSizes(props);
  const { minSize } = sizes;
  const rootRef = useRef<HTMLElement>(null);
  // The user menu's boundary, held as state so the menu renders with the mounted panel.
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const rootRefs = useMergedRefs(rootRef, ref, setPanel);
  const [isResizing, setResizing] = useState(false);
  const { isOverlay, isCollapseForced, largest } = useDockPanelBounds(rootRef, {
    ...rest,
    ...sizes,
    position,
  });
  const panes = readPanes(children);
  const enabledKeys = readEnabledKeys(panes);
  const state = useDockPanelState({
    ...rest,
    ...sizes,
    rootRef,
    defaultExpanded,
    enabledKeys,
    maxSize: largest,
  });
  const open = useDockPanelOpenState(state, {
    isOverlay,
    isCollapseForced,
    enabledKeys,
    handleRef,
  });
  const isShown = open.isOpen && !isOverlay;
  const openKey = isShown ? state.selectedKey : null;
  const focus = useDockPanelFocus({ openKey, enabledKeys, rootRef });
  const resetKey = useCollapseKey(isShown, state.sizeOwner);
  const data = {
    position,
    expanded: isShown,
    overlay: isOverlay,
    collapseForced: isCollapseForced,
    resizing: isResizing,
  };

  return (
    <section
      {...hooks.root({ className, props: rest, data })}
      ref={rootRefs}
      id={id}
      aria-label={label}
      style={isShown ? { [position === 'bottom' ? 'height' : 'width']: state.size } : undefined}
    >
      <Tabs
        {...hooks.slot('tabs')}
        selectedKey={state.selectedKey ?? undefined}
        onSelectionChange={state.setSelectedKey}
        size="sm"
      >
        <DockPanelLayout
          {...{ label, position, panes, state, focus, open, isShown, isOverlay, bodyId, resetKey }}
          {...{ minSize, maxSize: largest, showEdgeFades, onResizingChange: setResizing }}
          {...{ isCollapseForced, resizableWhileCollapsed, railFooter, userMenu, segment, panel }}
        />
      </Tabs>
    </section>
  );
}

export type { DockPanelPaneProps } from './dock-panel-pane.js';
export { DockPanelPane } from './dock-panel-pane.js';
export type { DockPanelSegmentProps } from './dock-panel-segment.js';
export { DockPanelSegment } from './dock-panel-segment.js';
