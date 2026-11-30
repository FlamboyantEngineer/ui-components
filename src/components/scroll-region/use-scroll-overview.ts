'use client';

import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { isSameOverviewLayers } from '../../utils/same-overview-layers.js';
import {
  buildScrollOverviewImage,
  resolveLayeredScrollOverviewSegments,
  type ScrollOverviewLayer,
  type ScrollOverviewMarker,
} from '../../utils/scroll-overview.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import type { SharedViewportObserver } from './use-shared-viewport-observer.js';

interface ScrollOverviewOptions {
  markers: readonly ScrollOverviewMarker[] | undefined;
  /** Named marker layers; they replace `markers`. */
  layers: readonly ScrollOverviewLayer[] | undefined;
}

export interface ScrollOverviewPaint {
  visible: boolean;
  /** The overview image for the viewport's visible height, or `none`. */
  image: string;
  /** The viewport's visible height in pixels. */
  height: number;
}

/**
 * Measures the viewport's visible and content heights and turns the markers into an overview image.
 * It paints only: scrolling, the scrollbars and their hit testing are untouched. Observers and the
 * pending frame are released when the markers go away or the region unmounts.
 */
export function useScrollOverview(
  viewport: RefObject<HTMLDivElement | null>,
  observer: SharedViewportObserver,
  { markers, layers }: ScrollOverviewOptions,
): ScrollOverviewPaint {
  // Markers written inline are new objects each render: equal ones keep the subscription and the
  // painted image.
  const activeLayers = useEqualValue(
    useMemo<readonly ScrollOverviewLayer[]>(
      () => layers ?? (markers ? [{ name: 'markers', markers }] : []),
      [layers, markers],
    ),
    isSameOverviewLayers,
  );
  const hasMarkers = activeLayers.some((layer) => layer.markers.length > 0);
  const [metrics, setMetrics] = useState({ height: 0, scrollHeight: 0 });
  // The last measure, compared here: an updater that returns the previous state still renders
  // and commits the region once after each change.
  const shown = useRef(metrics);

  useEffect(() => {
    const element = viewport.current;
    if (!element || !hasMarkers) return undefined;
    const measure = () => {
      const next = { height: element.clientHeight, scrollHeight: element.scrollHeight };
      if (isShallowEqual(shown.current, next)) return;
      shown.current = next;
      setMetrics(next);
    };
    return observer.subscribe(measure);
  }, [hasMarkers, observer, viewport]);

  const image = useMemo(
    () =>
      hasMarkers
        ? buildScrollOverviewImage(
            resolveLayeredScrollOverviewSegments(
              activeLayers,
              metrics.height,
              metrics.scrollHeight,
            ),
            metrics.height,
          )
        : 'none',
    [activeLayers, hasMarkers, metrics.height, metrics.scrollHeight],
  );
  const visible = hasMarkers && image !== 'none';
  // One object while nothing it holds changes, so the memoized overview draws only for a change.
  return useMemo(
    () => ({ visible, image, height: metrics.height }),
    [visible, image, metrics.height],
  );
}
