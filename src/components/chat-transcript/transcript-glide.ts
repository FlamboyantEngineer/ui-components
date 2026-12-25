import { type ScrollGlide, startGlide } from './transcript-motion.js';
import {
  isConcealed,
  type KeeperPosition,
  ownScrollTolerance,
  releasePosition,
  remember,
  type ScrollKeeperSources,
} from './transcript-position.js';
import { fitSpacer, trimSpacer } from './transcript-spacer.js';

/** Moves a running glide along with the anchored message when content above it changes height. */
export function followAnchor(position: KeeperPosition, viewport: HTMLElement, anchorTop: number) {
  const delta = position.glideTop === null ? 0 : anchorTop - position.glideTop;
  position.glideTop = anchorTop;
  if (!position.glide?.isRunning() || Math.abs(delta) < ownScrollTolerance) return;
  position.glide.shift(delta);
  viewport.scrollTop += delta;
  remember(position, viewport);
}

/**
 * Glides the view to the anchored message. Each frame first checks that the view is where the last
 * frame left it: a reader who scrolled meanwhile stops the glide and keeps their place.
 */
export function glideToAnchor(
  {
    position,
    sources,
    settle,
    onInterrupted,
  }: {
    position: KeeperPosition;
    sources: ScrollKeeperSources;
    settle: () => void;
    onInterrupted: (() => void) | undefined;
  },
  viewport: HTMLElement,
): ScrollGlide {
  position.glideTop = fitSpacer(sources, viewport, position.anchorKey)?.top ?? null;
  return startGlide(viewport, {
    target() {
      if (isConcealed(position, viewport)) return position.glideTop;
      // A reply that filled the space during the glide hands over to following it.
      if (position.hold === 'bottom') return viewport.scrollHeight - viewport.clientHeight;
      if (position.hold !== 'anchor') return null;
      const top = fitSpacer(sources, viewport, position.anchorKey)?.top ?? null;
      if (top !== null) followAnchor(position, viewport, top);
      return top;
    },
    step(top) {
      // A hidden view cannot move: the hold applies once it shows again.
      if (isConcealed(position, viewport)) return true;
      const { known } = position;
      if (known !== null && Math.abs(viewport.scrollTop - known) >= ownScrollTolerance + 0.5) {
        return false;
      }
      viewport.scrollTop = top;
      remember(position, viewport);
      return true;
    },
    done() {
      position.glide = null;
      settle();
    },
    interrupted() {
      position.glide = null;
      releasePosition(position, sources, viewport);
      trimSpacer(sources, viewport);
      remember(position, viewport);
      onInterrupted?.();
    },
  });
}
