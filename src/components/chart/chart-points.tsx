'use client';

import {
  createElement,
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { HookProps } from '../../core/hooks.js';
import type { Tone } from '../../core/props.js';
import {
  TooltipContext,
  type TooltipTriggerState,
  TooltipTriggerStateContext,
} from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import { useLatest } from '../../utils/use-latest.js';
import { TooltipContent } from '../tooltip/tooltip.js';
import { chartHooks as hooks } from './chart-hooks.js';
import {
  type ChartPoint,
  findNextPoint,
  horizontalKeys,
  verticalKeys,
} from './chart-point-keys.js';

/**
 * The handlers the plot's `<svg>` takes for all its drawn values: focus, hover and keys reach the
 * value's element and bubble here, so no value carries handlers of its own.
 */
interface ChartPlotHandlers {
  onFocus: (event: FocusEvent<SVGSVGElement>) => void;
  onBlur: (event: FocusEvent<SVGSVGElement>) => void;
  onPointerOver: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerOut: (event: PointerEvent<SVGSVGElement>) => void;
  onClick: (event: MouseEvent<SVGSVGElement>) => void;
  onKeyDown: (event: KeyboardEvent<SVGSVGElement>) => void;
}

interface ChartPoints {
  /** The value whose tooltip shows, while one is hovered or focused. */
  activeKey: string | null;
  /** The value in the tab order: the last focused one while it is drawn, else the first. */
  tabKey: string | undefined;
  /** The element the tooltip points at. */
  anchor: RefObject<SVGElement | null>;
  /** The plot's delegated handlers, stable across renders. */
  plotHandlers: ChartPlotHandlers;
  /** The ref callback of a value's element, the same function for the same key on every render. */
  refFor: (key: string) => (element: SVGElement | null) => void;
}

/** A drawn value's element, worked out once per geometry so a hover renders no other value again. */
export interface ChartMarkShape {
  key: string;
  element: 'circle' | 'rect' | 'path';
  /** The element's hook props, with `data-active` while it is the active value. */
  hooks: (isActive: boolean) => HookProps;
  /** The value's accessible name. */
  label: string;
  /** The element's geometry attributes (`cx`, `cy`, `r`, `x`, `y`, `width`, `height` or `d`). */
  geometry: Readonly<Record<string, number | string>>;
}

/**
 * Closes an open tooltip on Escape wherever focus is, as React Aria's tooltips do, so a tooltip
 * opened by hover can be dismissed without moving the pointer. The press goes no further. An Escape
 * that cancels an input method candidate stays the input method's.
 */
function useEscapeToClose(
  isOpen: boolean,
  close: () => void,
  anchor: RefObject<SVGElement | null>,
) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const owner = getOwnerDocument(anchor.current);
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || isComposingKey(event)) return;
      event.stopPropagation();
      close();
    };
    owner.addEventListener('keydown', onKeyDown, true);
    return () => owner.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, close, anchor]);
}

/**
 * The stable ref callback of each key, and the key of each element it was given. A callback lives
 * as long as its key is among the points (`prune`), not as long as its element: React detaches and
 * attaches refs again under StrictMode and when an element's type changes, and a new callback each
 * time would re-render every memoized mark.
 */
function useMarkElements() {
  const [registry] = useState(() => {
    const elements = new Map<string, SVGElement>();
    const keys = new WeakMap<EventTarget, string>();
    const callbacks = new Map<string, (element: SVGElement | null) => void>();
    const refFor = (key: string) => {
      let callback = callbacks.get(key);
      if (!callback) {
        let own: SVGElement | null = null;
        callback = (element) => {
          // Detaching forgets only the element this callback set, never a newer one.
          if (own && elements.get(key) === own) elements.delete(key);
          if (own) keys.delete(own);
          own = element;
          if (element) {
            elements.set(key, element);
            keys.set(element, key);
          }
        };
        callbacks.set(key, callback);
      }
      return callback;
    };
    const prune = (live: ReadonlyMap<string, unknown>) => {
      for (const key of callbacks.keys()) if (!live.has(key)) callbacks.delete(key);
    };
    return { elements, keys, refFor, prune };
  });
  return registry;
}

/**
 * One tab stop for a chart's drawn values: the arrow keys move along a series (across the
 * categories) and between series, Home and End jump to a series' ends, and the value hovered or
 * focused shows the tooltip until the pointer leaves, focus moves on or Escape is pressed.
 * `isVertical` runs the categories down, as the bars of a horizontal bar chart do. Pass the same
 * `points` array while the values are unchanged: it is indexed once per array.
 */
export function useChartPoints(points: readonly ChartPoint[], isVertical = false): ChartPoints {
  return useHeldChartPoints(points, useHeldKeys(), isVertical);
}

/** The keys of the values a reader stands on, and their setters. */
interface HeldKeys {
  /** The value focused last. */
  focusKey: string | null;
  setFocusKey: (key: string) => void;
  /** The value whose tooltip was opened last, until it closed. */
  activeKey: string | null;
  setActiveKey: (key: string | null) => void;
}

/** Holds a plot's focused and active values apart from its points, for a plot that keeps them drawn. */
export function useHeldKeys(): HeldKeys {
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  return { focusKey, setFocusKey, activeKey, setActiveKey };
}

/** `useChartPoints` with the focused and active keys held by the caller. */
export function useHeldChartPoints(
  points: readonly ChartPoint[],
  { focusKey, setFocusKey, activeKey: held, setActiveKey }: HeldKeys,
  isVertical = false,
): ChartPoints {
  const { elements, keys: keyOf, refFor, prune } = useMarkElements();
  const anchor = useRef<SVGElement | null>(null);
  const byKey = useMemo(() => new Map(points.map((point) => [point.key, point])), [points]);
  // Values that went give up their ref callbacks once their elements detached.
  useEffect(() => {
    prune(byKey);
  }, [byKey, prune]);
  // A value that went (filtered out, hidden or removed) gives up its tooltip, its anchor and the
  // Escape it claimed; one that comes back later does not reopen it.
  const isLive = held !== null && byKey.has(held);
  if (held !== null && !isLive) setActiveKey(null);
  const activeKey = isLive ? held : null;
  useEffect(() => {
    // A closed tooltip keeps no element it pointed at, which may have left the page.
    if (activeKey === null) anchor.current = null;
  }, [activeKey]);
  const close = useCallback(() => setActiveKey(null), [setActiveKey]);
  useEscapeToClose(activeKey !== null, close, anchor);
  const tabKey = focusKey !== null && byKey.has(focusKey) ? focusKey : points[0]?.key;
  const latest = useLatest({ byKey, keys: isVertical ? verticalKeys : horizontalKeys });
  const plotHandlers = useMemo<ChartPlotHandlers>(() => {
    const activate = (target: EventTarget) => {
      const key = keyOf.get(target);
      if (key === undefined) return undefined;
      anchor.current = elements.get(key) ?? null;
      setActiveKey(key);
      return key;
    };
    return {
      onFocus: (event) => {
        const key = activate(event.target);
        if (key !== undefined) setFocusKey(key);
      },
      onBlur: (event) => {
        if (keyOf.has(event.target)) setActiveKey(null);
      },
      // A finger hovers only while it is down, so a tap opens the tooltip and moving focus closes it.
      onPointerOver: (event) => {
        if (event.pointerType !== 'touch') activate(event.target);
      },
      onClick: (event) => void activate(event.target),
      onPointerOut: (event) => {
        if (event.pointerType !== 'touch' && keyOf.has(event.target)) setActiveKey(null);
      },
      onKeyDown: (event) => {
        // A modified arrow is a browser or host shortcut (Alt+ArrowLeft goes back), not a step.
        const { altKey, ctrlKey, metaKey, isComposing } = event.nativeEvent;
        if (altKey || ctrlKey || metaKey || isComposing) return;
        const key = keyOf.get(event.target);
        const from = key === undefined ? undefined : latest.current.byKey.get(key);
        if (!from) return;
        const all = [...latest.current.byKey.values()];
        const next = findNextPoint(all, from, { key: event.key, keys: latest.current.keys });
        if (!next) return;
        event.preventDefault();
        elements.get(next.key)?.focus();
      },
    };
  }, [elements, keyOf, latest, setActiveKey, setFocusKey]);
  return { activeKey, tabKey, anchor, plotHandlers, refFor };
}

/** A drawn value: one focusable, named element that renders again only when its own state changes. */
const ChartMark = /* @__PURE__ */ memo(function ChartMark({
  shape,
  isActive,
  isTabStop,
  pointRef,
}: {
  shape: ChartMarkShape;
  isActive: boolean;
  isTabStop: boolean;
  pointRef: (element: SVGElement | null) => void;
}) {
  return createElement(shape.element, {
    ...shape.hooks(isActive),
    ...shape.geometry,
    ref: pointRef,
    tabIndex: isTabStop ? 0 : -1,
    role: 'img',
    'aria-label': shape.label,
  });
});

/** The drawn values of a plot, each told only whether it is the active value and the tab stop. */
export function ChartMarks({
  shapes,
  points,
}: {
  shapes: readonly ChartMarkShape[];
  points: ChartPoints;
}) {
  return shapes.map((shape) => (
    <ChartMark
      key={shape.key}
      shape={shape}
      isActive={shape.key === points.activeKey}
      isTabStop={shape.key === points.tabKey}
      pointRef={points.refFor(shape.key)}
    />
  ));
}

interface ChartTooltipProps {
  /** The value whose tooltip shows; `null` hides it. */
  activeKey: string | null;
  anchor: RefObject<SVGElement | null>;
  /** Where the value sits on the other axis: its category or date. */
  title?: string | undefined;
  /** The series' name, beside a swatch in its color slot. */
  label: string;
  series: number;
  tone: Tone | undefined;
  /** The formatted value. */
  value: ReactNode;
  /** The caller's content, in place of the title, swatch, label and value; `null` keeps them. */
  content?: ReactNode;
}

interface ChartPlotProps {
  width: number;
  height: number;
  /** The plot's focusable values, from `useChartPoints`. */
  points: ChartPoints;
  /** What the active value's tooltip says. */
  tooltip: Omit<ChartTooltipProps, 'activeKey' | 'anchor'>;
  /** The axes and the drawn values. */
  children: ReactNode;
}

/** The tooltip's own content: the value's place, its series beside a swatch, and the value. */
function TooltipBody({ title, label, series, tone, value }: ChartTooltipProps) {
  return (
    <>
      {title ? (
        <>
          <span {...hooks.slot('tooltip-title')}>{title}</span>{' '}
        </>
      ) : null}
      <span {...hooks.slot('tooltip-swatch', { series, tone })} aria-hidden="true" />
      <span {...hooks.slot('tooltip-label')}>{label}</span>{' '}
      <span {...hooks.slot('tooltip-value')}>{value}</span>
    </>
  );
}

/** The tooltip of the hovered or focused value, pointing at its element. */
function ChartTooltip(props: ChartTooltipProps) {
  const { activeKey, anchor, content } = props;
  const isOpen = activeKey !== null;
  const state = useMemo<TooltipTriggerState>(
    () => ({ isOpen, shouldSkipAnimation: false, open: () => {}, close: () => {} }),
    [isOpen],
  );
  const context = useMemo(() => ({ triggerRef: anchor }), [anchor]);
  return (
    <TooltipContext value={context}>
      <TooltipTriggerStateContext value={state}>
        {isOpen ? (
          <TooltipContent key={activeKey} className={hooks.slotClass('tooltip')}>
            {content ?? <TooltipBody {...props} />}
          </TooltipContent>
        ) : null}
      </TooltipTriggerStateContext>
    </TooltipContext>
  );
}

/** A chart's plot: an SVG group of the axes and values, and the tooltip of the active value. */
export function ChartPlot({ width, height, points, tooltip, children }: ChartPlotProps) {
  return (
    <>
      <svg
        {...hooks.slot('plot')}
        {...points.plotHandlers}
        role="group"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
      >
        {children}
      </svg>
      <ChartTooltip activeKey={points.activeKey} anchor={points.anchor} {...tooltip} />
    </>
  );
}
