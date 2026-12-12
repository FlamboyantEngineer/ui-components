'use client';

import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import type { Key } from '../../core/props.js';
import { containsComposed, getComposedActiveElement } from '../../utils/focus-target.js';
import {
  closestHiddenSubtree,
  isHiddenOrGone,
  useFocusRecovery,
} from '../../utils/use-focus-recovery.js';
import { dockPanelHooks as hooks } from './dock-panel-hooks.js';

export interface DockPanelFocus {
  /** Registers the mounted tab of the pane with `key`. */
  setTabElement: (key: Key, node: HTMLElement | null) => void;
  /** Registers the mounted launcher of the pane with `key`. */
  setLauncherElement: (key: Key, node: HTMLElement | null) => void;
  /** Moves focus to the tab of the pane with `key` once the panel shows it. */
  requestFocus: (key: Key) => void;
}

interface FocusOptions {
  /** The pane shown beside the main content, if any. */
  openKey: Key | null;
  /** The enabled panes in the current display order. */
  enabledKeys: readonly Key[];
  rootRef: RefObject<HTMLElement | null>;
}

/** A registry of the current elements. Each rendered item owns its own ref callback. */
function useElementRegistry() {
  const elementsRef = useRef(new Map<Key, HTMLElement>());
  const setElement = useCallback((key: Key, node: HTMLElement | null) => {
    if (node) elementsRef.current.set(key, node);
    else elementsRef.current.delete(key);
  }, []);
  return { elementsRef, setElement };
}

/** Whether focus sits in a part of the panel that an update hid, such as its tabs or its body. */
function isFocusHidden(root: HTMLElement | null) {
  const active = root ? getComposedActiveElement(root) : null;
  return Boolean(root && active && containsComposed(root, active) && closestHiddenSubtree(active));
}

/** Whether an element can take focus: it is shown and not disabled. */
function isEnabled(element: HTMLElement | undefined): element is HTMLElement {
  return (
    element?.isConnected === true &&
    !element.hasAttribute('disabled') &&
    element.getAttribute('aria-disabled') !== 'true'
  );
}

const paneControlSelector = `.${hooks.slotClass('tab')}, .${hooks.slotClass('launcher')}`;

/** Native disabled controls and disabled pane navigation yield focus. */
function isDockFocusUnavailable(element: Element): boolean {
  return (
    isHiddenOrGone(element) ||
    element.matches(':disabled') ||
    (element.matches(paneControlSelector) && element.getAttribute('aria-disabled') === 'true')
  );
}

/**
 * Focus handoff between the collapsed launchers and the expanded tabs: a launcher that expands the
 * panel hands focus to its pane's tab, and when the panel collapses while focus is in its tabs or
 * its pane, focus moves to the selected pane's launcher. It runs after every commit, before the
 * browser drops focus from an element that became hidden. When the element holding focus is removed
 * or disabled instead, focus moves to the shown pane's tab, else to the first enabled launcher.
 */
export function useDockPanelFocus({ openKey, enabledKeys, rootRef }: FocusOptions): DockPanelFocus {
  const { elementsRef: tabsRef, setElement: setTabElement } = useElementRegistry();
  const { elementsRef: launchersRef, setElement: setLauncherElement } = useElementRegistry();
  const request = useRef<Key | null>(null);
  const previous = useRef(openKey);

  useLayoutEffect(() => {
    const before = previous.current;
    const requested = request.current;
    previous.current = openKey;
    request.current = null;
    if (openKey !== null && requested === openKey) {
      tabsRef.current.get(openKey)?.focus();
      return;
    }
    if (before === null || openKey !== null) return;
    if (isFocusHidden(rootRef.current)) launchersRef.current.get(before)?.focus();
  });
  useFocusRecovery(
    rootRef,
    () => {
      const shown = openKey === null ? undefined : tabsRef.current.get(openKey);
      if (shown) return shown;
      for (const key of enabledKeys) {
        const launcher = launchersRef.current.get(key);
        if (isEnabled(launcher)) return launcher;
      }
      return undefined;
    },
    { isUnavailable: isDockFocusUnavailable },
  );

  return {
    setTabElement,
    setLauncherElement,
    requestFocus: (key) => {
      request.current = key;
    },
  };
}
