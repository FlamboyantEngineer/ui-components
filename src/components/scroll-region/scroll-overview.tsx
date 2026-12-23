'use client';

import { type MouseEvent, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { createHooks, measuredProperty } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { measureScale } from '../../utils/element-scale.js';
import { observeViewport } from '../../utils/observe-viewport.js';
import { isSameOverviewLayers } from '../../utils/same-overview-layers.js';
import {
  buildScrollOverviewImage,
  resolveLayeredScrollOverviewSegments,
} from '../../utils/scroll-overview.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useTargetElement } from '../../utils/use-target-element.js';
import {
  isSameMetrics,
  markerAt,
  markerElements,
  measureMarkerLayers,
  type OverviewMetrics,
  type ScrollOverviewSource,
  type ScrollOverviewSourceLayer,
} from './scroll-overview-markers.js';
import { resolvePagePosition, resolveThumb, useThumbDrag } from './thumb-drag.js';
import type { ThumbScroll } from './thumb-keys.js';
import { useScrollTop } from './use-scroll-top.js';
import { useThumbWheel } from './use-thumb-wheel.js';

export type {
  ScrollOverviewElementMarker,
  ScrollOverviewSource,
  ScrollOverviewSourceLayer,
} from './scroll-overview-markers.js';

export interface ScrollOverviewProps extends RefProps<HTMLDivElement>, BaseProps {
  /** The element that scrolls, whose content the markers mark. */
  scrollRef: RefObject<HTMLElement | null>;
  /**
   * Named marker layers, by content range or by element, combined with equal weight where they
   * meet. One list of markers is one layer.
   */
  overviewLayers?: readonly ScrollOverviewSourceLayer[] | undefined;
  /**
   * Makes the markers pressable: a press on a marker scrolls the container to it and calls this
   * with the marker as given. Without it a press on the track pages the container toward it.
   */
  onMarkerActivate?: ((marker: ScrollOverviewSource) => void) | undefined;
}

const hooks = createHooks('scroll-overview', ['thumb']);

const noLayers: readonly ScrollOverviewSourceLayer[] = [];

const noMetrics: OverviewMetrics = { height: 0, scrollHeight: 0, layers: [] };

/**
 * Measures the container's visible and content heights and each marker's range, again when the
 * container, its content or a marked element resizes or the content changes.
 */
function useOverviewMetrics(
  container: HTMLElement | null,
  layers: readonly ScrollOverviewSourceLayer[],
): OverviewMetrics {
  const [metrics, setMetrics] = useState(noMetrics);
  // The last measure, compared here: an updater that returns the previous state still renders
  // and commits once after each change.
  const shown = useRef(noMetrics);
  useEffect(() => {
    const view = container?.ownerDocument.defaultView;
    if (!container || !view) return undefined;
    const measure = () => {
      const next = {
        height: container.clientHeight,
        scrollHeight: container.scrollHeight,
        layers: measureMarkerLayers(container, layers),
      };
      if (isSameMetrics(shown.current, next)) return;
      shown.current = next;
      setMetrics(next);
    };
    const observer = observeViewport(container, view, {
      measure,
      getExtraTargets: () => markerElements(layers),
      subtree: true,
      fonts: true,
    });
    measure();
    return () => observer.disconnect();
  }, [container, layers]);
  // Without a container there is nothing to measure; the last measure waits for the next one.
  return container ? metrics : noMetrics;
}

/** The thumb's place on the track, as tall as the visible height, and its dragging. */
function useOverviewThumb(
  scrollRef: RefObject<HTMLElement | null>,
  container: HTMLElement | null,
  metrics: OverviewMetrics,
) {
  const value = useScrollTop(container, metrics);
  const page = metrics.height;
  const scroll: ThumbScroll = {
    orientation: 'vertical',
    viewport: scrollRef,
    page,
    max: page > 0 ? Math.max(0, metrics.scrollHeight - page) : 0,
    rtl: false,
    onScrolled: () => undefined,
  };
  const thumb = resolveThumb({ track: page, page, max: scroll.max, value });
  return { scroll, thumb, drag: useThumbDrag(scroll, thumb.travel, { takesFocus: false }) };
}

/**
 * A custom vertical scrollbar for a scroll container whose native scrollbar the host hides: a
 * track as tall as the container's visible height, painted with where markers sit in its content,
 * and a thumb over them that follows the scroll position and scrolls the container when dragged.
 * A press on the track pages toward it, or with `onMarkerActivate` jumps to the marker pressed.
 * Markers are given by content range or by element; an element marker follows its element as the
 * content changes.
 */
export function ScrollOverview({
  scrollRef,
  overviewLayers = noLayers,
  onMarkerActivate,
  className,
  ref,
  ...rest
}: ScrollOverviewProps) {
  // Markers written inline are new objects each render: equal ones keep the measured sources, so
  // the observers are not rebuilt and every marker measured again on each parent render.
  const sources = useEqualValue(overviewLayers, isSameOverviewLayers);
  // The element, not the ref: a container that mounts in a later commit is measured when it does.
  const container = useTargetElement(scrollRef);
  const metrics = useOverviewMetrics(container, sources);
  // Painted from the measurements alone, so a scroll frame, which moves only the thumb, keeps it.
  const image = useMemo(
    () =>
      buildScrollOverviewImage(
        resolveLayeredScrollOverviewSegments(metrics.layers, metrics.height, metrics.scrollHeight),
        metrics.height,
      ),
    [metrics],
  );
  const isInteractive = onMarkerActivate !== undefined;
  const { scroll, thumb, drag } = useOverviewThumb(scrollRef, container, metrics);
  const [root, setRoot] = useForwardedRef(ref);
  useThumbWheel(root, { viewport: scrollRef, page: metrics.height, rtl: false });
  // A press on the track: onto the marker there, if markers are pressable, else a page that way.
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const container = scrollRef.current;
    if (!container || event.target !== event.currentTarget) return;
    const box = event.currentTarget.getBoundingClientRect();
    const y = (event.clientY - box.top) / measureScale(event.currentTarget).y;
    const marker = onMarkerActivate ? markerAt(metrics, y) : null;
    if (marker) {
      container.scrollTo({ top: marker.top });
      onMarkerActivate?.(marker.source);
    } else if (scroll.max > 0) {
      container.scrollTo({ top: resolvePagePosition(scroll, y < thumb.offset) });
    }
  };
  return (
    <div
      {...rest}
      {...hooks.root({
        className,
        data: { empty: image === 'none', interactive: isInteractive, scrollable: scroll.max > 0 },
      })}
      ref={setRoot}
      aria-hidden="true"
      style={{
        ...measuredProperty('scroll-overview-image', image),
        position: 'relative',
        height: metrics.height,
      }}
      onClick={onClick}
    >
      <div
        {...hooks.slot('thumb')}
        hidden={scroll.max === 0}
        style={{
          position: 'absolute',
          top: thumb.offset,
          height: thumb.size,
          touchAction: 'none',
        }}
        {...drag}
        onPointerDown={(event) => {
          if (event.button === 0) event.stopPropagation();
          drag.onPointerDown(event);
        }}
      />
    </div>
  );
}
