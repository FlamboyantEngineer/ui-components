// A live chart's view: it follows the newest sample or holds where the reader left it
// (specs/CHART.md, UIC-CHART-19).

import type { ScaleInterval } from '../../utils/linear-scale.js';

/** Whether the view follows the newest sample, with its width, or holds a range. */
export type LiveView =
  { isFollowing: true; span: number } | { isFollowing: false; span: number; held: ScaleInterval };

/**
 * The extent a live view moves in: the data's, widened to one span after the oldest sample while
 * the stream is younger, so a young stream fills the window from the left.
 */
export function readLiveExtent(extent: ScaleInterval, span: number): ScaleInterval {
  return [extent[0], Math.max(extent[1], extent[0] + span)];
}

/**
 * The visible range: the last span up to the newest sample while following, else the held range,
 * slid forward, at its width, once the stream drops the samples under its start.
 */
export function readLiveRange(view: LiveView, extent: ScaleInterval): ScaleInterval {
  const [oldest, newest] = extent;
  if (view.isFollowing) {
    const end = Math.max(newest, oldest + view.span);
    return [end - view.span, end];
  }
  const [low, high] = view.held;
  const shift = Math.max(0, oldest - low);
  return [low + shift, high + shift];
}

/**
 * The view after the reader moves it: the whole extent (a reset) follows at `span`; a range that
 * still reaches the newest sample follows at its width; any other holds.
 */
export function moveLiveView(
  range: ScaleInterval,
  options: { extent: ScaleInterval; moving: ScaleInterval; span: number },
): LiveView {
  const { extent, moving, span } = options;
  if (range[0] <= moving[0] && range[1] >= moving[1]) return { isFollowing: true, span };
  const width = range[1] - range[0];
  if (range[1] >= extent[1]) return { isFollowing: true, span: width };
  return { isFollowing: false, span: width, held: range };
}
