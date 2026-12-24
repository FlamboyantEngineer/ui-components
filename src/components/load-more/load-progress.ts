import { findOverlayScrollContainer } from '../../utils/find-scroll-container.js';

/**
 * The size of what the control's scrolling container (else the document) holds, as a key that
 * changes when a load adds or removes content, wherever the control sits in it.
 */
export function readContentExtent(control: Element): string {
  const root = findOverlayScrollContainer(control) ?? control.ownerDocument.documentElement;
  return `${root.scrollWidth}x${root.scrollHeight}`;
}

/**
 * Whether the control is within reach now, as the in-view observer counts it: inside its scrolling
 * container's box (else the window's), widened by `scrollOffset` of its size past the end. A control
 * that left the page or takes no room (inside `display: none`) is never within reach.
 */
export function isWithinReach(control: Element, scrollOffset: number | undefined): boolean {
  if (!control.isConnected) return false;
  const rect = control.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  const root = findOverlayScrollContainer(control);
  const view = control.ownerDocument.defaultView;
  const box = root?.getBoundingClientRect() ?? {
    top: 0,
    left: 0,
    bottom: view?.innerHeight ?? 0,
    right: view?.innerWidth ?? 0,
  };
  const offset = scrollOffset !== undefined && Number.isFinite(scrollOffset) ? scrollOffset : 0;
  const width = (box.right - box.left) * Math.max(0, offset);
  const height = (box.bottom - box.top) * Math.max(0, offset);
  return (
    rect.bottom >= box.top &&
    rect.top <= box.bottom + height &&
    rect.right >= box.left - width &&
    rect.left <= box.right + width
  );
}
