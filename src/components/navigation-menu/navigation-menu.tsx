'use client';

import {
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps } from '../../core/events.js';
import { measuredProperty } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import { useInteractOutside } from '../../primitives/index.js';
import { NestedOverlaysContext, useNestedOverlays } from '../../utils/nested-overlays.js';
import { startTimer } from '../../utils/start-timer.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  NavigationMenuContext,
  navigationMenuHooks as hooks,
  type NavigationMenuOpenReason,
  type NavigationMenuState,
} from './navigation-menu-state.js';

export interface NavigationMenuProps extends RefProps<HTMLElement>, BaseProps, AriaLabellingProps {
  /** The menu's `NavigationMenuItem`s and top-level `NavigationMenuLink`s. */
  children?: ReactNode;
  /** The key of the item whose panel is open, or `null` for none (controlled). */
  openKey?: Key | null | undefined;
  /** The item open at first when uncontrolled. Defaults to none. */
  defaultOpenKey?: Key | null | undefined;
  /** Called when a panel opens, or with `null` when the open one closes. */
  onOpenKeyChange?: ((key: Key | null) => void) | undefined;
  /** A resting mouse or pen opens an item's panel. Defaults to true. */
  openOnHover?: boolean | undefined;
  /** Milliseconds a pointer rests on an item before its panel opens. Defaults to 200. */
  openDelay?: number | undefined;
  /** Milliseconds a panel opened by hover stays open after the pointer leaves. Defaults to 300. */
  closeDelay?: number | undefined;
}

/** The open panel's border box as the menu's measured properties. */
function toPanelSize(size: { width: number; height: number } | null): CSSProperties | undefined {
  if (!size) return undefined;
  return {
    ...measuredProperty('navigation-menu-panel-width', size.width),
    ...measuredProperty('navigation-menu-panel-height', size.height),
  };
}

interface MenuStateOptions {
  /** Receives the open panel. */
  panelRef: (panel: HTMLDivElement | null) => void;
  openOnHover: boolean;
  openDelay: number;
  closeDelay: number;
  /** Whether a panel is drawn: the open key's item may be gone or disabled. */
  hasPanel: RefObject<boolean>;
}

/** The state items share: the open key, why it opened, and the hover delays before it changes. */
function useMenuState(
  openKey: Key | null,
  setOpenKey: (key: Key | null) => void,
  { panelRef, openOnHover, openDelay, closeDelay, hasPanel }: MenuStateOptions,
): NavigationMenuState {
  const hovered = useRef<Key | null>(null);
  const timer = useRef<{ key: Key; cancel: () => void } | null>(null);
  const latestSetKey = useLatest(setOpenKey);
  const cancelHover = useCallback((key?: Key) => {
    const pending = timer.current;
    if (!pending || (key !== undefined && key !== pending.key)) return;
    pending.cancel();
    timer.current = null;
  }, []);
  useLayoutEffect(() => {
    if (!openOnHover || hovered.current !== openKey) hovered.current = null;
    return () => cancelHover();
  }, [cancelHover, openKey, openOnHover]);

  return useMemo<NavigationMenuState>(() => {
    const setOpen = (key: Key | null, reason: NavigationMenuOpenReason) => {
      cancelHover();
      hovered.current = reason === 'hover' ? key : null;
      latestSetKey.current(key);
    };
    const getOpenReason = () =>
      openKey !== null && openKey === hovered.current ? 'hover' : 'press';
    return {
      openKey,
      setOpen,
      getOpenReason,
      cancelHover,
      hoverStart: (key) => {
        if (!openOnHover) return;
        cancelHover();
        // A pressed panel stays until pressed again; one the pointer opened switches at once.
        if (openKey === key) return;
        const isPanelOpen = openKey !== null && hasPanel.current;
        if (isPanelOpen && getOpenReason() === 'press') return;
        if (isPanelOpen) setOpen(key, 'hover');
        else timer.current = { key, cancel: startTimer(openDelay, () => setOpen(key, 'hover')) };
      },
      hoverEnd: () => {
        cancelHover();
        if (openKey === null || getOpenReason() !== 'hover') {
          // A controlled menu can decline a hover. Once the pointer leaves, the host owns any
          // later opening of that item.
          hovered.current = null;
          return;
        }
        timer.current = {
          key: openKey,
          cancel: startTimer(closeDelay, () => setOpen(null, 'hover')),
        };
      },
      panelRef,
    };
  }, [openKey, latestSetKey, cancelHover, panelRef, openOnHover, openDelay, closeDelay, hasPanel]);
}

/**
 * Site navigation: a `<nav>` landmark with a list of top-level links and items whose panels hold
 * links and other content. One panel opens at a time, by press or by a resting pointer, and closes
 * on Escape, a press outside, focus leaving the menu, or a press on one of its links. It publishes
 * `data-open` and the open panel's size, so a stylesheet can place and animate one shared box.
 */
export function NavigationMenu({
  children,
  openKey: openKeyProp,
  defaultOpenKey = null,
  onOpenKeyChange,
  openOnHover = true,
  openDelay = 200,
  closeDelay = 300,
  ref,
  className,
  ...rest
}: NavigationMenuProps) {
  const rootRef = useRef<HTMLElement>(null);
  const rootRefs = useMergedRefs(rootRef, ref);
  const [openKey, setOpenKey] = useControllableState(openKeyProp, defaultOpenKey, onOpenKeyChange);
  // The open item's panel; an open key whose item was removed has none, so the menu shows closed.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const panelSize = useElementSize(panel, { box: 'border-box' });
  const hasPanel = useLatest(panel !== null);
  const state = useMenuState(openKey, setOpenKey, {
    panelRef: setPanel,
    openOnHover,
    openDelay,
    closeDelay,
    hasPanel,
  });
  const isOpen = panel !== null;
  // A menu or list opened from the panel is drawn outside the menu, but is part of the panel.
  const nested = useNestedOverlays();

  useInteractOutside({
    ref: rootRef,
    isDisabled: !isOpen,
    onInteractOutside: () => {
      if (!nested.hasOpenOverlay()) state.setOpen(null, 'press');
    },
  });

  // Focus moving to an element outside the menu closes it; focus dropped on nothing (a press on
  // a panel's text) leaves it open, and a press outside closes it on its own.
  const closeOnFocusLeave = (event: FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget;
    if (nested.hasOpenOverlay()) return;
    if (isOpen && next !== null && !event.currentTarget.contains(next)) {
      state.setOpen(null, 'press');
    }
  };

  return (
    <nav
      ref={rootRefs}
      {...rest}
      {...hooks.root({ className, data: { open: isOpen } })}
      style={toPanelSize(isOpen ? panelSize : null)}
      onBlur={closeOnFocusLeave}
    >
      <NavigationMenuContext value={state}>
        <NestedOverlaysContext value={nested}>
          <ul {...hooks.slot('list')}>{children}</ul>
        </NestedOverlaysContext>
      </NavigationMenuContext>
    </nav>
  );
}
