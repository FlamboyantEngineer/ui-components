import { readOffset, readViewportPadding, resolveTopAlignment } from './transcript-geometry.js';
import type { ScrollKeeperSources } from './transcript-position.js';

/** Sets the spacer after the feed to `height` pixels, unless it is within a pixel of it. */
export function resizeSpacer(sources: ScrollKeeperSources, height: number) {
  const spacer = sources.spacer();
  if (spacer && Math.abs((Number.parseFloat(spacer.style.height) || 0) - height) >= 1) {
    spacer.style.height = `${height}px`;
  }
}

/**
 * Shrinks the spacer to what the view still shows of it, once the view no longer holds the anchor:
 * the reader keeps their place, and scrolling down then ends where the content ends rather than in
 * the space kept for a reply. It never grows the spacer.
 */
export function trimSpacer(sources: ScrollKeeperSources, viewport: HTMLElement) {
  const spacer = sources.spacer();
  const height = spacer ? Number.parseFloat(spacer.style.height) || 0 : 0;
  if (!spacer || height <= 0) return;
  const end =
    viewport.scrollTop + readOffset(spacer, viewport) + readViewportPadding(viewport).bottom;
  const shown = viewport.scrollTop + viewport.clientHeight - end;
  resizeSpacer(sources, Math.min(height, Math.max(0, Math.ceil(shown))));
}

/** Sizes the spacer so the anchored message can reach the top; returns that scroll position. */
export function fitSpacer(
  sources: ScrollKeeperSources,
  viewport: HTMLElement,
  anchorKey: string | null,
): { top: number; reserve: number } | null {
  const element = anchorKey === null ? null : sources.element(anchorKey);
  const spacer = sources.spacer();
  if (!element) return null;
  const top = resolveTopAlignment(element, viewport);
  if (!spacer) return { top, reserve: 0 };
  const spacerTop = viewport.scrollTop + readOffset(spacer, viewport);
  const end = spacerTop + readViewportPadding(viewport).bottom;
  const reserve = top + viewport.clientHeight - end;
  resizeSpacer(sources, Math.max(0, Math.ceil(reserve)));
  return { top, reserve };
}
