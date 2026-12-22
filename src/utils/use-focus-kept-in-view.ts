'use client';

import { type RefObject, useEffect } from 'react';
import { isFocused } from './composed-focus.js';
import { isElement, isNode } from './is-element.js';
import { getOwnerWindow } from './owner-window.js';

/** Presses and gestures that move the scroll area by hand; after one, the reader owns the scroll. */
const HAND_SCROLLS = ['wheel', 'pointerdown', 'touchstart'] as const;

/** How many frames after a focus move its own scroll may still arrive in. */
const FOCUS_SCROLL_FRAMES = 2;

/**
 * Where the scrolled content starts in the window, which moves when anything scrolls the content,
 * and its height, which changes as rows are measured.
 */
function readContentOrigin(scroller: HTMLElement) {
  const box = scroller.getBoundingClientRect();
  return {
    top: box.top - scroller.scrollTop,
    left: box.left - scroller.scrollLeft,
    height: scroller.scrollHeight,
  };
}

/** Whether any part of `element` shows in the scroller's box. */
function overlapsView(element: Element, scroller: HTMLElement): boolean {
  const view = scroller.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return box.bottom > view.top && box.top < view.bottom;
}

/**
 * The focused element a scroller keeps in view, and whether a scroll was the reader's or the
 * page's own. The hook's reveals and the scroll of a focus move leave the content where they put
 * it, and so does content that changed its height; any other scroll that finds it elsewhere lets the
 * element go.
 */
function createKeptFocus(scroller: HTMLElement) {
  let kept: Element | null = null;
  let origin = readContentOrigin(scroller);
  let framesLeft = 0;
  let frame = 0;
  const view = getOwnerWindow(scroller);
  const settle = () => {
    framesLeft -= 1;
    if (framesLeft > 0) frame = view.requestAnimationFrame(settle);
  };
  const stopSettling = () => {
    view.cancelAnimationFrame(frame);
    framesLeft = 0;
  };
  return {
    keep: ({ target }: Event) => {
      stopSettling();
      kept = isElement(target) ? target : null;
      origin = readContentOrigin(scroller);
      framesLeft = FOCUS_SCROLL_FRAMES;
      frame = view.requestAnimationFrame(settle);
    },
    release: () => {
      kept = null;
    },
    reveal: () => {
      if (!kept || !isFocused(kept) || !scroller.contains(kept)) return;
      kept.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      origin = readContentOrigin(scroller);
    },
    onScroll: ({ target }: Event) => {
      if (!kept || !isNode(target) || !target.contains(scroller)) return;
      const next = readContentOrigin(scroller);
      if (Math.abs(next.top - origin.top) < 1 && Math.abs(next.left - origin.left) < 1) return;
      // Measured rows move the content too: the browser keeps the offset inside a shorter content.
      const isResized = next.height !== origin.height;
      // The scroll of a focus move brings the element into view; any other one is not for it.
      if (isResized || (framesLeft > 0 && overlapsView(kept, scroller))) origin = next;
      else kept = null;
    },
    stop: stopSettling,
  };
}

/**
 * Keeps the focused element of a virtualized collection that measures its rows (a table, a tree, a
 * list view, a board cell) in view while they are measured (UIC-TABLE-7.5). A focus move scrolls
 * to where the focused row was estimated to be; once the rows drawn around it are measured, the
 * content grows or shrinks and can push the focused row out of view. Each time the content changes
 * size, the element focused inside the scroll area is revealed again, until anything else scrolls
 * (the reader, the page around the collection or code) or focus moves out.
 */
export function useFocusKeptInView(
  scrollRef: RefObject<HTMLElement | null>,
  isActive: boolean,
  /** Changes whenever the scroll element mounts afresh, so the new one is watched. */
  mountKey = '',
) {
  useEffect(() => {
    const scroller = scrollRef.current;
    const view = scroller?.ownerDocument.defaultView;
    if (!isActive || !scroller || !view?.ResizeObserver) return undefined;
    const focus = createKeptFocus(scroller);
    const observer = new view.ResizeObserver(focus.reveal);
    for (const child of scroller.children) observer.observe(child);
    scroller.addEventListener('focusin', focus.keep);
    scroller.addEventListener('focusout', focus.release);
    for (const type of HAND_SCROLLS)
      scroller.addEventListener(type, focus.release, { passive: true });
    // Capturing on the window hears the page and every scroller around the collection, before the
    // virtualizer draws and measures rows for the scroll; a shadow root keeps its scrolls inside.
    const targets = [view, scroller];
    for (const target of targets) target.addEventListener('scroll', focus.onScroll, true);
    return () => {
      focus.stop();
      observer.disconnect();
      scroller.removeEventListener('focusin', focus.keep);
      scroller.removeEventListener('focusout', focus.release);
      for (const type of HAND_SCROLLS) scroller.removeEventListener(type, focus.release);
      for (const target of targets) target.removeEventListener('scroll', focus.onScroll, true);
    };
  }, [scrollRef, isActive, mountKey]);
}
