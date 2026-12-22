import { type ScrollGlide, startGlide } from './transcript-motion.js';
import {
  type KeeperPosition,
  ownScrollTolerance,
  releasePosition,
  remember,
  type ScrollKeeperSources,
} from './transcript-position.js';
import { fitSpacer, trimSpacer } from './transcript-spacer.js';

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
  fitSpacer(sources, viewport, position.anchorKey);
  return startGlide(viewport, {
    target() {
      // A reply that filled the space during the glide hands over to following it.
      if (position.hold === 'bottom') return viewport.scrollHeight - viewport.clientHeight;
      if (position.hold !== 'anchor') return null;
      return fitSpacer(sources, viewport, position.anchorKey)?.top ?? null;
    },
    step(top) {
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
