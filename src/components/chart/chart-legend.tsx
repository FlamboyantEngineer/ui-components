'use client';

import { type ReactNode, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, Key, Orientation, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { dashboardStrings } from '../../core/strings/index.js';
import { ToggleButton, ToggleButtonGroup } from '../../primitives/index.js';
import { materializeIterator } from '../../utils/materialize-iterator.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { useKeySet } from '../../utils/use-key-set.js';
import type { ChartSeries } from './chart.js';
import { chartLegendHooks as hooks } from './chart-hooks.js';

/** Which series a chart hides, controlled or not. */
export interface ChartHiddenKeysProps {
  /** The hidden series, controlled. */
  hiddenKeys?: Iterable<Key> | undefined;
  /** The series hidden at first, uncontrolled. */
  defaultHiddenKeys?: Iterable<Key> | undefined;
  /** Called with the hidden series after the reader shows or hides one. */
  onHiddenKeysChange?: ((keys: Set<Key>) => void) | undefined;
}

/** The swatch matches the geometry the host draws for a series. */
export interface ChartLegendItem extends ChartSeries {
  swatch?: 'line' | 'dashed' | 'band' | undefined;
}

export interface ChartLegendProps
  extends BaseProps, AriaLabellingProps, ChartHiddenKeysProps, RefProps<HTMLDivElement> {
  /** The series, in the order of their color slots. */
  items: readonly ChartLegendItem[];
  /** Default swatch for items without their own. */
  swatch?: ChartLegendItem['swatch'];
  /** A visible entry was hovered, focused or restored and can be drawn in front. */
  onHighlight?: ((id: Key) => void) | undefined;
  /** Lays the items out in a row or a column; the arrow keys follow. Defaults to `horizontal`. */
  orientation?: Orientation | undefined;
}

/**
 * Whether a bar or line chart draws its legend by default: with more than one series, or while a
 * series is hidden, so a series the owner's data left alone and hidden can still be shown again.
 */
function hasLegendByDefault(series: readonly { id: Key }[], hidden: ReadonlySet<Key>): boolean {
  return series.length > 1 || series.some((entry) => hidden.has(entry.id));
}

/** The hidden series: the caller's when controlled, otherwise the component's own. */
export function useHiddenKeys({
  hiddenKeys,
  defaultHiddenKeys,
  onHiddenKeysChange,
}: ChartHiddenKeysProps): [ReadonlySet<Key>, (keys: Set<Key>) => void] {
  const controlled = useKeySet(hiddenKeys);
  const [initial] = useState(() => new Set(materializeIterator(defaultHiddenKeys ?? [])));
  return useControllableState<ReadonlySet<Key>>(
    controlled,
    initial,
    onHiddenKeysChange && ((keys) => onHiddenKeysChange(new Set(keys))),
  );
}

/**
 * A chart's legend: one toggle button per series, with a swatch in the series' color slot, that
 * shows or hides the series. The last shown series stays shown. The arrow keys move between items.
 */
export function ChartLegend({
  items,
  swatch,
  onHighlight,
  hiddenKeys,
  defaultHiddenKeys,
  onHiddenKeysChange,
  orientation = 'horizontal',
  className,
  ...rest
}: ChartLegendProps) {
  const strings = useText(dashboardStrings);
  const [hidden, setHidden] = useHiddenKeys({ hiddenKeys, defaultHiddenKeys, onHiddenKeysChange });
  const shown = items.filter((item) => !hidden.has(item.id)).map((item) => item.id);
  return (
    <ToggleButtonGroup
      aria-label={rest['aria-labelledby'] ? undefined : strings.chartLegend}
      {...rest}
      {...hooks.root({ className, props: rest, data: { orientation } })}
      orientation={orientation}
      selectionMode="multiple"
      disallowEmptySelection
      selectedKeys={shown}
      onSelectionChange={(keys) => {
        for (const id of keys) if (hidden.has(id)) onHighlight?.(id);
        setHidden(new Set(items.filter((item) => !keys.has(item.id)).map((item) => item.id)));
      }}
    >
      {items.map((item, series) => (
        <ToggleButton
          key={toKeyIdentity(item.id)}
          id={item.id}
          {...hooks.slot('item', { series, tone: item.tone })}
          onHoverStart={() => {
            if (!hidden.has(item.id)) onHighlight?.(item.id);
          }}
          onFocus={() => {
            if (!hidden.has(item.id)) onHighlight?.(item.id);
          }}
        >
          <span
            {...hooks.slot('swatch', {
              series,
              tone: item.tone,
              key: item.id,
              swatch: item.swatch ?? swatch,
            })}
            aria-hidden="true"
          />
          <span {...hooks.slot('label')}>{item.label}</span>
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** The series a chart hides, and its legend unless it draws none. */
interface SeriesLegend {
  hidden: ReadonlySet<Key>;
  legend: ReactNode;
}

/**
 * The series a chart hides and the legend it draws by default or as `showLegend` asks. `options`
 * say how the legend's swatches look and what hears a highlighted entry.
 */
export function useSeriesLegend(
  series: readonly ChartLegendItem[],
  { showLegend, ...hiddenProps }: ChartHiddenKeysProps & { showLegend: boolean | undefined },
  options?: Pick<ChartLegendProps, 'swatch' | 'onHighlight'>,
): SeriesLegend {
  const [hidden, setHidden] = useHiddenKeys(hiddenProps);
  const isShown = showLegend ?? hasLegendByDefault(series, hidden);
  return {
    hidden,
    legend: isShown ? (
      <ChartLegend {...options} items={series} hiddenKeys={hidden} onHiddenKeysChange={setHidden} />
    ) : null,
  };
}
