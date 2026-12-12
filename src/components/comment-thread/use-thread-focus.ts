'use client';

import { type FocusEvent, useLayoutEffect, useRef } from 'react';
import { isFocused, isFocusLost } from '../../utils/composed-focus.js';
import { listTabbables } from '../../utils/tabbable.js';
import { focusWithRetry } from '../../utils/use-focus-request.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';

/** A permanent tabIndex would intercept clicks meant to focus a containing collection item. */
export function threadFocusTarget(thread: HTMLElement) {
  if (!thread.hasAttribute('tabindex')) {
    thread.tabIndex = -1;
    thread.addEventListener('blur', () => thread.removeAttribute('tabindex'), { once: true });
  }
  return thread;
}

function replacement(thread: HTMLElement, row: Element | null) {
  const header = thread.querySelector(`:scope > .${hooks.slotClass('header')}`);
  const body = thread.querySelector(`:scope > .${hooks.slotClass('body')}`);
  if (body?.hasAttribute('hidden')) {
    return (
      header?.querySelector<HTMLElement>(`.${hooks.slotClass('expand')}`) ??
      threadFocusTarget(thread)
    );
  }
  const composer = body?.querySelector(`:scope > .${hooks.slotClass('composer')}`);
  for (const slot of [row, header, composer]) {
    const control = slot?.isConnected && listTabbables(slot)[0];
    if (control) return control;
  }
  return threadFocusTarget(thread);
}

function nearbyRow(control: Element) {
  const row = control.closest(`.${hooks.slotClass('item')}, .${hooks.slotClass('more')}`);
  return row?.nextElementSibling ?? row?.previousElementSibling ?? null;
}

/** Keep a nearby destination for controls a host can hide or remove, including a whole comment. */
export function useThreadFocus() {
  const last = useRef<{ thread: HTMLElement; control: Element; neighbor: Element | null } | null>(
    null,
  );
  useLayoutEffect(() => {
    const previous = last.current;
    if (!previous) return undefined;
    const { thread, control, neighbor } = previous;
    if (control.isConnected && !control.closest('[hidden]')) {
      previous.neighbor = nearbyRow(control);
      return undefined;
    }
    last.current = null;
    if (!isFocusLost(thread) && !isFocused(control, thread)) return undefined;
    // React Aria can keep the page inert until a removed confirmation releases its focus scope.
    return focusWithRetry(() => (thread.closest('[inert]') ? null : replacement(thread, neighbor)));
  });
  return (event: FocusEvent<HTMLDivElement>) => {
    const { currentTarget: thread, target: control } = event;
    // For a portal, remember the control that opened it.
    if (!thread.contains(control)) return;
    last.current = { thread, control, neighbor: nearbyRow(control) };
  };
}
