'use client';

import {
  isValidElement,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { flattenChildren } from '../../utils/flatten-children.js';
import { containsComposed, getComposedActiveElement, isFocused } from '../../utils/focus-target.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { warnInDevelopment } from '../../utils/warn-in-development.js';
import { Drawer } from '../drawer/drawer.js';
import { ResizeHandle } from '../split-view/split-view.js';
import { dockPanelHooks as hooks } from './dock-panel-hooks.js';
import type {
  DockPanelLauncherPane,
  DockPanelOpenState,
  DockPanelPosition,
} from './dock-panel-launchers.js';
import { DockPanelPane, DockPanelPaneContext, type DockPanelPaneProps } from './dock-panel-pane.js';
import type { DockPanelState } from './use-dock-panel-state.js';

/** A pane element with what its tab and launcher show. */
export interface PaneEntry {
  element: ReactElement<DockPanelPaneProps>;
  launcher: DockPanelLauncherPane;
}

interface BoundsOptions {
  position: DockPanelPosition;
  minSize: number;
  maxSize: number;
  minMainSize: number | undefined;
  overlayBelow: number | undefined;
  collapseBelow: number | undefined;
}

interface DockPanelSeparatorProps {
  label: string;
  position: DockPanelPosition;
  state: DockPanelState;
  minSize: number;
  maxSize: number;
  bodyId: string;
  /** Collapsed, the separator stays draggable but leaves the tab order to the toggle. */
  isCollapsed: boolean;
  /** Changes whenever the panel collapses, which abandons a drag in progress. */
  resetKey: unknown;
  onResizingChange: (isResizing: boolean) => void;
}

/** The element every pane renders into, and the places that can hold it. */
interface PaneHost {
  element: HTMLElement;
  /** Holds the panes while no drawer does. */
  bodyRef: (node: HTMLElement | null) => void;
  /** Holds the panes while the drawer is open. */
  drawerRef: (node: HTMLElement | null) => void;
}

interface DockPanelPanesProps {
  bodyId: string;
  position: DockPanelPosition;
  panes: readonly PaneEntry[];
  /** The body shows the selected pane: the panel is expanded and docked. */
  isShown: boolean;
  isOverlay: boolean;
  open: DockPanelOpenState;
}

interface DockPanelDrawerProps {
  position: DockPanelPosition;
  /** The selected pane, which titles the drawer. */
  entry: PaneEntry;
  state: DockPanelOpenState;
  /** Receives the element that holds the panes in the drawer. */
  holderRef: ((node: HTMLElement | null) => void) | undefined;
}

const subscribeToNothing = () => () => undefined;

/** Arrow keys step 5 % of this many pixels (10), Shift+arrows 1 % (2). */
const keyboardExtent = 200;

/** How a development warning names an element's type. */
function nameOf(type: ReactElement['type']): string {
  if (typeof type === 'string') return `<${type}>`;
  return typeof type === 'function' && type.name !== '' ? type.name : 'child element';
}

/** The `DockPanelPane` children, each with what its tab and launcher show. */
export function readPanes(children: ReactNode): PaneEntry[] {
  return flattenChildren(children)
    .filter((child): child is ReactElement<DockPanelPaneProps> => {
      if (!isValidElement(child)) return false;
      if (child.type === DockPanelPane) return true;
      warnInDevelopment(
        `DockPanel draws only DockPanelPane children; a ${nameOf(child.type)} is left out.`,
      );
      return false;
    })
    .map((element) => {
      const { id, label, icon, count, countVariant, launcherCountVariant, isDisabled } =
        element.props;
      return {
        element,
        launcher: { id, label, icon, count, countVariant, launcherCountVariant, isDisabled },
      };
    });
}

/** The keys of the panes whose tabs are enabled, in order. */
export function readEnabledKeys(panes: readonly PaneEntry[]): Key[] {
  return panes.flatMap((pane) => (!pane.launcher.isDisabled ? [pane.launcher.id] : []));
}

/**
 * Whether the panel is an overlay, from its parent's width, and its largest size: `maxSize`,
 * lowered to leave `minMainSize` of the parent along the panel's axis, never below `minSize`. The
 * parent is measured when it resizes, never during a drag.
 */
export function useDockPanelBounds(rootRef: RefObject<HTMLElement | null>, options: BoundsOptions) {
  const { position, minSize, maxSize, minMainSize, overlayBelow, collapseBelow } = options;
  const parent = useElementSize(rootRef, { parent: true, box: 'client' });
  if (parent === null) {
    return { isOverlay: false, isCollapseForced: false, largest: Math.max(minSize, maxSize) };
  }
  const extent = position === 'bottom' ? parent.height : parent.width;
  const room = minMainSize === undefined ? maxSize : Math.min(maxSize, extent - minMainSize);
  const isOverlay = overlayBelow !== undefined && parent.width < overlayBelow;
  return {
    isOverlay,
    // The drawer, below its own width, takes over from a forced collapse.
    isCollapseForced: !isOverlay && collapseBelow !== undefined && extent < collapseBelow,
    largest: Math.max(minSize, room),
  };
}

/**
 * The window splitter on the panel's inner edge, sizing the panel in pixels. Collapsed it stays
 * draggable: a drag expands the panel and keeps resizing it in the same gesture.
 */
export function DockPanelSeparator({
  label,
  position,
  state,
  minSize,
  maxSize,
  bodyId,
  isCollapsed,
  resetKey,
  onResizingChange,
}: DockPanelSeparatorProps) {
  const strings = useText(commonStrings, contentStrings);
  return (
    <ResizeHandle
      className={hooks.slotClass('handle')}
      orientation={position === 'bottom' ? 'horizontal' : 'vertical'}
      sizedPane={position === 'start' ? 'before' : 'after'}
      value={state.size}
      minValue={minSize}
      maxValue={maxSize}
      extent={keyboardExtent}
      aria-label={strings.resizePanel(label)}
      aria-controls={bodyId}
      tabIndex={isCollapsed ? -1 : 0}
      isDisabled={state.selectedKey === null}
      onChange={state.changeSize}
      onChangeEnd={state.commitSize}
      onChangeCancel={state.cancelSize}
      onResizingChange={onResizingChange}
      resetKey={resetKey}
    />
  );
}

// The pane host is made once, in render, before any holder exists; appending it to a holder in
// another window's document adopts it there.
/** The elements the pane host can sit in: the panel body, or the drawer while it is open. */
interface PaneHolders {
  body: HTMLElement | null;
  drawer: HTMLElement | null;
}

function createPaneHost(): PaneHost {
  // eslint-disable-next-line no-restricted-globals
  const element = document.createElement('div');
  element.className = hooks.slotClass('panes');
  const holders: PaneHolders = {
    body: null,
    drawer: null,
  };
  const place = () => {
    const holder = holders.drawer ?? holders.body;
    if (!holder || element.parentNode === holder) return;
    // Moving an element blurs what it holds; focus stays put where the element lands shown. The
    // holder may still be hidden while React commits, so focus that does not take is retried once
    // the commit has shown it.
    const active = getComposedActiveElement(element);
    holder.append(element);
    if (!isHTMLElement(active) || !containsComposed(element, active)) return;
    active.focus({ preventScroll: true });
    if (!isFocused(active)) queueMicrotask(() => active.focus({ preventScroll: true }));
  };
  return {
    element,
    bodyRef(node) {
      holders.body = node;
      place();
    },
    drawerRef(node) {
      holders.drawer = node;
      place();
    },
  };
}

/**
 * One element for every pane, which the body holds and the open drawer borrows: the panes render
 * into it through a portal, so moving it keeps them mounted. It is `null` on the server and while
 * hydrating, when the panes render in place in the body.
 */
function usePaneHost(): PaneHost | null {
  const isHydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  // eslint-disable-next-line no-restricted-globals -- see createPaneHost
  const [host] = useState(() => (typeof document === 'undefined' ? null : createPaneHost()));
  return isHydrated ? host : null;
}

/**
 * The body and, while an overlay, the drawer: the panes render once, into the pane host the body
 * holds and the open drawer borrows. Each is its tab's panel, so the selected one shows.
 */
export function DockPanelPanes({
  bodyId,
  position,
  panes,
  isShown,
  isOverlay,
  open,
}: DockPanelPanesProps) {
  const host = usePaneHost();
  const selected = panes.find((pane) => pane.launcher.id === open.selectedKey);
  const elements = (
    <DockPanelPaneContext value>{panes.map((entry) => entry.element)}</DockPanelPaneContext>
  );
  return (
    <>
      <div {...hooks.slot('body')} ref={host?.bodyRef} id={bodyId} hidden={!isShown}>
        {host ? createPortal(elements, host.element) : elements}
      </div>
      {isOverlay && selected ? (
        <DockPanelDrawer
          position={position}
          entry={selected}
          state={open}
          holderRef={host?.drawerRef}
        />
      ) : null}
    </>
  );
}

/** The drawer that holds the panes while the panel is an overlay, titled by the selected pane. */
function DockPanelDrawer({ position, entry, state, holderRef }: DockPanelDrawerProps) {
  return (
    <Drawer
      className={hooks.slotClass('drawer')}
      side={position}
      title={entry.launcher.label}
      showCloseButton
      isOpen={state.isOpen}
      onOpenChange={state.setOpen}
    >
      <div {...hooks.slot('drawer-body')} ref={holderRef} />
    </Drawer>
  );
}

/**
 * Whether the selected pane shows: the expanded state while docked; while an overlay, whether the
 * drawer is open, which only a launcher or the toggle opens and which closes when the panel docks.
 */
export function useDockPanelOpenState(
  state: DockPanelState,
  { isOverlay, isCollapseForced }: { isOverlay: boolean; isCollapseForced: boolean },
): DockPanelOpenState {
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  if (!isOverlay && isDrawerOpen) setDrawerOpen(false);
  // Collapsed by the layout: nothing opens it, and the expanded state it keeps is left as it is.
  if (isCollapseForced) return { selectedKey: null, isOpen: false, setOpen: () => undefined };
  return isOverlay
    ? { selectedKey: state.selectedKey, isOpen: isDrawerOpen, setOpen: setDrawerOpen }
    : {
        selectedKey: state.selectedKey,
        isOpen: state.isExpanded && state.selectedKey !== null,
        setOpen: state.setExpanded,
      };
}
