'use client';

import { useState } from 'react';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { type LiveView, moveLiveView, readLiveExtent, readLiveRange } from './live-view.js';
import type { ChartViewportProps } from './numeric-axis.js';

export interface LinkedChartLiveProps {
  /**
   * Follows the newest sample of every channel, showing this much of x, with a Live toggle in the
   * header. The chart then holds its view itself: `visibleRange` and `defaultVisibleRange` are
   * ignored, and `onVisibleRangeChange` hears the reader's moves.
   */
  liveSpan?: number | undefined;
}

/** The live controls: whether the view follows the newest sample, and the toggle's action. */
export interface LiveControls {
  isFollowing: boolean;
  setFollowing: (isFollowing: boolean) => void;
}

/**
 * The viewport props and extent of a live chart's view, and its controls. Without `liveSpan` the
 * props and extent pass through.
 */
export function useLiveView(
  props: ChartViewportProps & LinkedChartLiveProps,
  extent: ScaleInterval,
) {
  const { liveSpan } = props;
  const [view, setView] = useState<LiveView>(() => ({ isFollowing: true, span: liveSpan ?? 0 }));
  if (liveSpan === undefined || !(liveSpan > 0))
    return { viewProps: props, extent, live: undefined };
  // A reader who zoomed in can always zoom back out to the span the host asked for.
  const moving = readLiveExtent(extent, Math.max(liveSpan, view.span));
  const range = readLiveRange(view, extent);
  const live: LiveControls = {
    isFollowing: view.isFollowing,
    // Following again keeps the width the reader chose.
    setFollowing: (isFollowing) =>
      setView(
        isFollowing
          ? { isFollowing, span: range[1] - range[0] }
          : { isFollowing, span: range[1] - range[0], held: range },
      ),
  };
  const viewProps: ChartViewportProps = {
    ...props,
    visibleRange: range,
    defaultVisibleRange: undefined,
    onVisibleRangeChange: (next) => {
      setView(moveLiveView(next, { extent, moving, span: liveSpan }));
      props.onVisibleRangeChange?.(next);
    },
  };
  return { viewProps, extent: moving, live };
}
