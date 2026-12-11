'use client';

import {
  memo,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { clamp } from '../../utils/clamp.js';
import { measureScale } from '../../utils/element-scale.js';
import { isFocused } from '../../utils/focus-target.js';
import { useEnterExit } from '../../utils/use-enter-exit.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import { MIN_THUMB_SIZE } from './scroll-region-defaults.js';
import { scrollRegionHooks as hooks } from './styling-hooks.js';
import {
  readScrollPosition,
  scrollViewportTo,
  type ThumbScroll,
  useThumbKeys,
} from './thumb-keys.js';
import type { OverlayMeasurement } from './use-overlay-metrics.js';
import { useThumbWheel } from './use-thumb-wheel.js';

interface OverlayScrollbarsProps {
  /** Tab order of the thumbs; native editable viewports already provide keyboard scrolling. */
  tabIndex?: 0 | -1 | undefined;
  /** Decorations inside the vertical track, behind the thumb. */
  verticalMarks?: ReactNode;
  /** The natively scrolling viewport the thumbs scroll. */
  viewport: RefObject<HTMLElement | null>;
  /** The viewport's id, which each thumb controls. */
  viewportId: string | undefined;
  /** The viewport's measured geometry and track refs. */
  measurement: OverlayMeasurement;
  /** Draw the horizontal track. */
  drawX: boolean;
  /** Draw the vertical track. */
  drawY: boolean;
  /** The visibility mode shows the tracks now; a focused thumb also keeps them shown. */
  isVisible: boolean;
}

interface ThumbProps extends ThumbScroll {
  tabIndex?: 0 | -1 | undefined;
  viewportId: string | undefined;
  /** Measured length of the track the thumb travels in. */
  track: number;
  /** Scroll position at the last measurement. */
  value: number;
}

interface FocusProps {
  /** Called when focus enters or leaves the thumb, including when a focused thumb disappears. */
  onFocusChange: (isFocused: boolean) => void;
}

interface TrackProps extends ThumbProps, FocusProps {
  marks?: ReactNode;
  trackRef: (element: HTMLElement | null) => void;
  /** Show the track; it stays mounted through its exit. */
  isVisible: boolean;
}

interface ThumbDrag {
  start: number;
  value: number;
  /** Viewport pixels per track pixel along the thumb's axis. */
  scale: number;
}

/**
 * A focused thumb that disappears hands focus back to the viewport it scrolls and reports that it
 * lost focus, since a removed element fires no blur.
 */
function useFocusHandback(
  viewport: RefObject<HTMLElement | null>,
  onFocusChange: FocusProps['onFocusChange'],
) {
  const thumb = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const element = thumb.current;
    const scroller = viewport.current;
    // The tree the thumb lives in, read before the thumb leaves it.
    const root = element?.getRootNode();
    return () => {
      if (isFocused(element, root)) {
        scroller?.focus({ preventScroll: true });
        onFocusChange(false);
      }
    };
  }, [viewport, onFocusChange]);
  return thumb;
}

/** Pointer dragging with capture: the viewport scrolls in proportion to the thumb's travel. */
function useThumbDrag(thumb: ThumbProps, travel: number) {
  const vertical = thumb.orientation === 'vertical';
  const coordinate = (event: PointerEvent) => (vertical ? event.clientY : event.clientX);
  return usePointerDrag<HTMLDivElement, ThumbDrag>({
    onStart: (event) => {
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      const track = measureScale(event.currentTarget.parentElement ?? event.currentTarget);
      return {
        start: coordinate(event),
        value: clamp(readScrollPosition(thumb), 0, thumb.max),
        scale: vertical ? track.y : track.x,
      };
    },
    onMove: (event, active) => {
      if (travel <= 0) return;
      const delta = (coordinate(event) - active.start) / active.scale;
      scrollViewportTo(thumb, clamp(active.value + (delta / travel) * thumb.max, 0, thumb.max));
    },
  });
}

function OverlayThumb({ onFocusChange, ...props }: ThumbProps & FocusProps) {
  const { orientation, viewport, viewportId, track, page, max, value, rtl } = props;
  const strings = useText(commonStrings, contentStrings);
  const thumb = useFocusHandback(viewport, onFocusChange);
  useThumbWheel(thumb, { viewport, page, rtl });
  useThumbKeys(thumb, props);
  const vertical = orientation === 'vertical';
  const size =
    max > 0 ? Math.min(track, Math.max(MIN_THUMB_SIZE, (track * page) / (max + page))) : track;
  const travel = track - size;
  const position = clamp(value, 0, max);
  const offset = max > 0 ? (position / max) * travel : 0;
  const dragHandlers = useThumbDrag(props, travel);

  return (
    <div
      ref={thumb}
      {...hooks.slot('thumb', { orientation })}
      role="scrollbar"
      aria-label={vertical ? strings.scrollVertically : strings.scrollHorizontally}
      aria-controls={viewportId}
      aria-orientation={orientation}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      // Counted from the inline start, which is the right in a right-to-left region.
      aria-valuenow={Math.round(!vertical && props.rtl ? max - position : position)}
      tabIndex={max > 0 ? (props.tabIndex ?? 0) : -1}
      hidden={track <= 0}
      style={{
        position: 'absolute',
        pointerEvents: 'auto',
        touchAction: 'none',
        ...(vertical ? { top: offset, height: size } : { left: offset, width: size }),
      }}
      {...dragHandlers}
    />
  );
}

/** A press on the track, beside the thumb, scrolls one visible length toward the pointer. */
function pageTowardPointer(event: PointerEvent<HTMLDivElement>, thumb: ThumbProps) {
  const element = event.currentTarget.firstElementChild;
  if (event.button !== 0 || event.target !== event.currentTarget || !element) return;
  event.preventDefault();
  const rect = element.getBoundingClientRect();
  const before =
    thumb.orientation === 'vertical' ? event.clientY < rect.top : event.clientX < rect.left;
  const current = clamp(readScrollPosition(thumb), 0, thumb.max);
  scrollViewportTo(thumb, clamp(current + (before ? -thumb.page : thumb.page), 0, thumb.max));
}

function OverlayTrack({ trackRef, isVisible, onFocusChange, marks, ...thumb }: TrackProps) {
  const element = useRef<HTMLDivElement | null>(null);
  const { isMounted, isEntering, isExiting } = useEnterExit(element, isVisible);
  const setElement = useCallback(
    (node: HTMLDivElement | null) => {
      element.current = node;
      trackRef(node);
    },
    [trackRef],
  );
  if (!isMounted) return null;
  return (
    <div
      {...hooks.slot('track', {
        orientation: thumb.orientation,
        entering: isEntering,
        exiting: isExiting,
      })}
      ref={setElement}
      onPointerDown={(event) => pageTowardPointer(event, thumb)}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
    >
      <OverlayThumb {...thumb} onFocusChange={onFocusChange} />
      {marks}
    </div>
  );
}

/**
 * Overlay thumbs for a natively scrolling viewport: content, wheel and touch scrolling stay native,
 * and React draws only the thumbs, positioned with inline offsets inside tracks the stylesheet places.
 * Tracks show and hide with the visibility mode, staying mounted through their exit.
 */
export const OverlayScrollbars = memo(function OverlayScrollbars({
  viewport,
  viewportId,
  measurement,
  drawX,
  drawY,
  isVisible,
  verticalMarks,
  tabIndex,
}: OverlayScrollbarsProps) {
  const { metrics, schedule, verticalTrackRef, horizontalTrackRef } = measurement;
  const [isFocused, setFocused] = useState(false);
  const shared = {
    viewport,
    viewportId,
    tabIndex,
    rtl: metrics.rtl,
    onScrolled: schedule,
    isVisible: isVisible || isFocused,
    onFocusChange: setFocused,
  };
  return (
    <>
      {drawY ? (
        <OverlayTrack
          {...shared}
          marks={verticalMarks}
          orientation="vertical"
          trackRef={verticalTrackRef}
          track={metrics.trackY}
          page={Math.max(0, metrics.height - metrics.header)}
          max={Math.max(0, metrics.contentHeight - metrics.height)}
          value={metrics.top}
        />
      ) : null}
      {drawX ? (
        <OverlayTrack
          {...shared}
          orientation="horizontal"
          trackRef={horizontalTrackRef}
          track={metrics.trackX}
          page={metrics.width}
          max={Math.max(0, metrics.contentWidth - metrics.width)}
          value={metrics.left}
        />
      ) : null}
    </>
  );
});
