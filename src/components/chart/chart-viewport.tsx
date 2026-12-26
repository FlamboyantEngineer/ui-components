'use client';

import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useMemo,
  useState,
} from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { useText } from '../../core/provider.js';
import { commonStrings, dashboardStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isContextMenuKey } from '../../utils/is-context-menu-key.js';
import { isElement } from '../../utils/is-element.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { ContextMenuTrigger } from '../context-menu/context-menu.js';
import { Menu, type MenuEntry } from '../menu/menu.js';
import { chartHooks as hooks } from './chart-hooks.js';
import { countTicks } from './chart-layout.js';
import {
  type ChartViewportProps,
  createNumericAxis,
  isAxisRange,
  moveChartRange,
} from './numeric-axis.js';
import { useMenuMarkHandover } from './use-mark-handover.js';
import {
  type PlotDragAt,
  type PlotPoint,
  type PlotZoomAt,
  readPlotPoint,
  usePlotPointer,
} from './use-plot-pointer.js';
import { type PlotGesture, readPointerX, useViewportDrag } from './use-viewport-drag.js';
import { getReadingFormat } from './value-format.js';

export function useChartViewport(
  options: ChartViewportProps,
  extent: ScaleInterval,
  pixels: ScaleInterval,
) {
  const {
    xScale = 'linear',
    defaultVisibleRange,
    visibleRange,
    onVisibleRangeChange,
    formatX,
  } = options;
  const [own, setRange] = useControllableState<ScaleInterval | undefined>(
    visibleRange,
    defaultVisibleRange,
  );
  const low = Math.max(own?.[0] ?? -Infinity, extent[0]);
  const high = Math.min(own?.[1] ?? Infinity, extent[1]);
  const domain = useMemo(
    () => (isAxisRange([low, high], xScale) ? ([low, high] as const) : extent),
    [low, high, xScale, extent],
  );
  const { locale } = useLocale();
  const [left, right] = pixels;
  const axis = useMemo(
    () =>
      createNumericAxis({
        kind: xScale,
        domain,
        range: [left, right],
        format: formatX,
        locale,
        tickCount: countTicks(right - left, 100),
      }),
    [xScale, domain, left, right, formatX, locale],
  );
  const change = (requested: ScaleInterval) => {
    const range: ScaleInterval = [
      Math.max(extent[0], requested[0]),
      Math.min(extent[1], requested[1]),
    ];
    if (!isAxisRange(range, xScale) || (range[0] === domain[0] && range[1] === domain[1])) return;
    setRange(range[0] === extent[0] && range[1] === extent[1] ? undefined : range);
    onVisibleRangeChange?.(range);
  };
  const zoom = (factor: number, anchor = 0.5) =>
    change(moveChartRange(axis, extent, { factor, anchor, shift: 0 }));
  const pan = (shift: number, from = axis) =>
    change(moveChartRange(from, extent, { factor: 1, anchor: 0, shift }));
  const canPan = domain[0] > extent[0] || domain[1] < extent[1];
  return {
    axis,
    canPan,
    /** Writes an x coordinate or a distance along x. */
    writeX: formatX ?? getReadingFormat(locale),
    zoom,
    pan,
    change,
    reset: () => change(extent),
  };
}

export type NumericViewport = ReturnType<typeof useChartViewport>;

interface ViewportSurfaceProps {
  view: NumericViewport;
  label: string;
  children: ReactNode | ((draggedMark: string | undefined) => ReactNode);
  /**
   * Additional placement actions at the context pointer or the keyboard's focused coordinate.
   * `point`, in plot coordinates, is where a pointer opened the menu; a keyboard menu has none.
   */
  getItems?: ((x: number, target?: string, point?: PlotPoint) => MenuEntry[]) | undefined;
  /**
   * The whole menu for a pointer at a point outside the data area, such as an axis, if that point
   * has one of its own. Otherwise the plot menu opens.
   */
  menuAt?: ((point: PlotPoint) => MenuEntry[] | undefined) | undefined;
  /** Starts a marker drag from the element under the pointer. Other drags pan the plot. */
  startMark?: ((target: EventTarget) => PlotGesture | undefined) | undefined;
  /** Claims a Ctrl+wheel at a point before it zooms x, as a y axis gutter does. */
  zoomAt?: PlotZoomAt | undefined;
  /** Claims a Ctrl+drag at a point before it pans or selects, as a y axis gutter does. */
  dragAt?: PlotDragAt | undefined;
}

function navigateByKey(event: KeyboardEvent, view: NumericViewport) {
  if (
    event.target !== event.currentTarget ||
    isComposingKey(event.nativeEvent) ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  switch (event.key) {
    case 'ArrowLeft':
      view.pan(-0.2);
      break;
    case 'ArrowRight':
      view.pan(0.2);
      break;
    case '+':
    case '=':
      view.zoom(0.5);
      break;
    case '-':
      view.zoom(2);
      break;
    case 'Home':
      view.reset();
      break;
    default:
      return;
  }
  event.preventDefault();
}

interface MenuLocation {
  x: number;
  target?: string | undefined;
  point?: PlotPoint | undefined;
}

/** Where the plot menu opened, and its entries there. */
function useViewportMenu(
  view: NumericViewport,
  {
    getItems,
    startMark,
    menuAt,
    rootRef,
  }: Pick<ViewportSurfaceProps, 'getItems' | 'startMark' | 'menuAt'> & {
    rootRef: RefObject<HTMLElement | null>;
  },
) {
  const strings = useText(commonStrings, dashboardStrings);
  const [location, setLocation] = useState<MenuLocation>();
  const { axis } = view;
  const middle = axis.invert((axis.range[0] + axis.range[1]) / 2);
  const noteMark = useMenuMarkHandover(rootRef);
  const locate = (target: EventTarget, x: number, point?: PlotPoint) => {
    noteMark(target);
    setLocation({ x, target: startMark?.(target)?.id, point });
  };
  /** Opens the menu at a pointer: the plot coordinate under it and the drawing point. */
  const locatePointer = (event: MouseEvent<HTMLDivElement>) =>
    locate(
      event.target,
      readPointerX(event.currentTarget, event.clientX, view),
      readPlotPoint(event.currentTarget, event),
    );
  const own = location?.point ? menuAt?.(location.point) : undefined;
  const items = own ?? [
    ...(getItems?.(location?.x ?? middle, location?.target, location?.point) ?? []),
    { id: 'reset', label: strings.chartResetView, onAction: view.reset },
  ];
  return { items, locate, locatePointer, middle };
}

export function ViewportSurface({
  view,
  label,
  children,
  getItems,
  startMark,
  zoomAt,
  dragAt,
  menuAt,
}: ViewportSurfaceProps) {
  const { rootRef, hint } = usePlotPointer(view, zoomAt);
  const { items, locate, locatePointer, middle } = useViewportMenu(view, {
    getItems,
    startMark,
    menuAt,
    rootRef,
  });
  const { axis } = view;
  const { selection, active, drag, ownsPress } = useViewportDrag(view, startMark, dragAt);
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isContextMenuKey(event)) {
      const value = isElement(event.target)
        ? event.target.closest('[data-coordinate]')?.getAttribute('data-coordinate')
        : undefined;
      locate(
        event.target,
        value && startMark?.(event.target)?.axis !== 'y' ? Number(value) : middle,
      );
    }
    navigateByKey(event, view);
  };
  return (
    <ContextMenuTrigger>
      <div
        {...hooks.slot('viewport', {
          gesture: active?.gesture ?? hint ?? (view.canPan ? 'pan' : 'idle'),
          'range-start': axis.domain[0],
          'range-end': axis.domain[1],
        })}
        {...drag}
        ref={rootRef}
        role="group"
        aria-label={label}
        tabIndex={0}
        // Touch drags pan and brush the chart; a vertical swipe and two fingers stay the page's.
        style={{ touchAction: 'pan-y pinch-zoom' }}
        onKeyDown={keyDown}
        onPointerDownCapture={(event) => {
          if (event.pointerType === 'touch') locatePointer(event);
        }}
        onContextMenu={(event) => {
          // The Control+press of an axis drag on macOS asks for no menu.
          if (ownsPress.current) event.preventDefault();
          else locatePointer(event);
        }}
      >
        {typeof children === 'function' ? children(active?.markId) : children}
        {selection ? (
          <div
            {...hooks.slot('selection')}
            aria-hidden="true"
            style={{
              left: axis.map(selection[0]),
              width: axis.map(selection[1]) - axis.map(selection[0]),
            }}
          />
        ) : null}
      </div>
      <Menu aria-label={label} items={items} />
    </ContextMenuTrigger>
  );
}
