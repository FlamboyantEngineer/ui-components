'use client';

import { type ReactNode, type RefObject, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { createHooks, measuredProperty } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';

/** A color at a position along the ramp, from 0 (bottom or left) to 1 (top or right). */
export interface ColorLegendStop {
  position: number;
  /** A CSS color, as the host's palette gives it. */
  color: string;
}

/** A named mark at a position along the ramp, already formatted for the data. */
export interface ColorLegendTick {
  position: number;
  label: string;
}

/** A key below the ramp for a value outside it, such as one that is missing or out of range. */
export interface ColorLegendSwatch {
  label: string;
  /** A CSS color the swatch shows. */
  color?: string | undefined;
  /** What the swatch draws instead of a color, such as the pattern the data uses. */
  pattern?: ReactNode;
}

export interface ColorLegendProps extends BaseProps, RefProps<HTMLDivElement> {
  /** What the colors stand for; names the legend. */
  label: string;
  /** The unit, written after the label in brackets. No conversion is made. */
  unit?: string | undefined;
  /** The colors the host samples its palette at. The first and last reach the ends of the ramp. */
  stops: readonly ColorLegendStop[];
  /** The named marks along the ramp. Labels that are blank are left out. */
  ticks: readonly ColorLegendTick[];
  /** Lines across the ramp, for marks the host makes on the data. */
  lines?: readonly number[] | undefined;
  /** Keys for values the ramp does not hold. */
  swatches?: readonly ColorLegendSwatch[] | undefined;
  /** The ramp runs `vertical` (bottom to top, the default) or `horizontal` (left to right). */
  orientation?: 'vertical' | 'horizontal' | undefined;
}

const hooks = createHooks('color-legend', [
  'title',
  'ramp',
  'line',
  'tick',
  'tick-label',
  'swatches',
  'swatch-item',
  'swatch',
  'swatch-label',
  'empty',
  'description',
]);

/**
 * Entries with a finite position, clamped to 0–1 and sorted; of entries at one position, the first
 * given stays.
 */
export function orderColorLegendEntries<Entry extends { position: number }>(
  entries: readonly Entry[],
): Entry[] {
  const kept: Entry[] = [];
  const placed = entries
    .flatMap((entry) => (Number.isFinite(entry.position) ? [entry] : []))
    .map((entry, index) => ({ entry, index, at: Math.min(1, Math.max(0, entry.position)) }))
    .sort((a, b) => a.at - b.at || a.index - b.index);
  let previous = Number.NaN;
  for (const { entry, at } of placed) {
    if (at === previous) continue;
    previous = at;
    kept.push({ ...entry, position: at });
  }
  return kept;
}

/** The CSS gradient of the ramp, toward the top or the right. */
export function toColorLegendRamp(
  stops: readonly ColorLegendStop[],
  orientation: 'vertical' | 'horizontal',
): string {
  const direction = orientation === 'horizontal' ? 'to right' : 'to top';
  const parts = stops.map(({ position, color }) => `${color} ${String(position * 100)}%`);
  return `linear-gradient(${direction}, ${parts.join(', ')})`;
}

/** Whether two boxes overlap. */
/** The room, in pixels, kept between two shown tick labels. */
const tickLabelGap = 4;

function overlaps(a: DOMRect, b: DOMRect) {
  const gap = tickLabelGap;
  return (
    a.left < b.right + gap &&
    b.left < a.right + gap &&
    a.top < b.bottom + gap &&
    b.top < a.bottom + gap
  );
}

/**
 * Hides the tick labels that would overlap, or come within four pixels of, one already shown, the two ends first, then the others
 * in order, whenever the legend changes size.
 */
function useFittedTicks(root: RefObject<HTMLDivElement | null>, key: string) {
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return undefined;
    const fit = () => {
      const labels = [...element.querySelectorAll<HTMLElement>(`.${hooks.className}__tick-label`)];
      for (const label of labels) delete label.dataset['hidden'];
      const ends = labels.length > 1 ? [labels[0], labels.at(-1)] : labels.slice(0, 1);
      const order = [...ends, ...labels.slice(1, -1)].flatMap((label) => (label ? [label] : []));
      const shown: DOMRect[] = [];
      for (const label of order) {
        const box = label.getBoundingClientRect();
        if (shown.some((other) => overlaps(other, box))) label.dataset['hidden'] = 'true';
        else shown.push(box);
      }
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [root, key]);
}

function ColorLegendRamp({
  stops,
  ticks,
  lines,
  orientation,
}: {
  stops: readonly ColorLegendStop[];
  ticks: readonly ColorLegendTick[];
  lines: readonly number[];
  orientation: NonNullable<ColorLegendProps['orientation']>;
}) {
  return (
    <div
      {...hooks.slot('ramp')}
      aria-hidden="true"
      style={measuredProperty('color-legend-ramp', toColorLegendRamp(stops, orientation))}
    >
      {lines
        .filter((position) => position >= 0 && position <= 1)
        .map((position, index) => (
          <span
            key={`line:${String(index)}`}
            {...hooks.slot('line')}
            style={measuredProperty('color-legend-position', `${String(position * 100)}%`)}
          />
        ))}
      {ticks.map((tick) => (
        <span
          key={`tick:${String(tick.position)}`}
          {...hooks.slot('tick')}
          style={measuredProperty('color-legend-position', `${String(tick.position * 100)}%`)}
        >
          <span {...hooks.slot('tick-label')}>{tick.label}</span>
        </span>
      ))}
    </div>
  );
}

function ColorLegendSwatches({ swatches }: { swatches: readonly ColorLegendSwatch[] }) {
  return (
    <ul {...hooks.slot('swatches')} aria-hidden="true">
      {swatches.map((swatch, index) => (
        <li key={`swatch:${String(index)}`} {...hooks.slot('swatch-item')}>
          <span
            {...hooks.slot('swatch', { pattern: swatch.pattern !== undefined })}
            style={
              swatch.color === undefined
                ? undefined
                : measuredProperty('color-legend-swatch-color', swatch.color)
            }
          >
            {swatch.pattern}
          </span>
          <span {...hooks.slot('swatch-label')}>{swatch.label}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A read-only key to a host's numeric colors: a ramp of the colors it samples, ticks it names and
 * swatches for values outside the ramp. The legend is an image named by its label and described by
 * every tick and swatch, so no name is lost when a label has no room to show.
 */
export function ColorLegend({
  label,
  unit,
  stops,
  ticks,
  lines = [],
  swatches = [],
  orientation = 'vertical',
  className,
  ref,
  ...rest
}: ColorLegendProps) {
  const strings = useText(contentStrings, dashboardStrings);
  const descriptionId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRefs(rootRef, ref);
  const ordered = useMemo(() => {
    const placedStops = orderColorLegendEntries(stops);
    const placedTicks = orderColorLegendEntries(ticks.filter((tick) => tick.label.trim() !== ''));
    return { stops: placedStops, ticks: placedTicks };
  }, [stops, ticks]);
  const isEmpty = ordered.stops.length < 2 || ordered.ticks.length === 0;
  const name = unit ? `${label} [${unit}]` : label;
  const description = [
    ...(isEmpty ? [strings.noData] : ordered.ticks.map((tick) => tick.label)),
    ...swatches.map((swatch) => swatch.label),
  ].join(', ');
  useFittedTicks(rootRef, `${orientation}:${ordered.ticks.map((tick) => tick.label).join('|')}`);
  return (
    <div
      {...rest}
      {...hooks.root({ className, props: rest, data: { orientation, empty: isEmpty } })}
      ref={mergedRef}
      role="img"
      aria-label={name}
      aria-describedby={descriptionId}
    >
      <span {...hooks.slot('title')} aria-hidden="true">
        {name}
      </span>
      {isEmpty ? (
        <span {...hooks.slot('empty')} aria-hidden="true">
          {strings.noData}
        </span>
      ) : (
        <ColorLegendRamp
          stops={ordered.stops}
          ticks={ordered.ticks}
          lines={lines}
          orientation={orientation}
        />
      )}
      {swatches.length > 0 ? <ColorLegendSwatches swatches={swatches} /> : null}
      <span id={descriptionId} hidden>
        {description}
      </span>
    </div>
  );
}
