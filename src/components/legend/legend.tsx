'use client';

// A key to the colors and marks of a view: a list of marks with their words (UIC-LEGEND-1).

import type { ReactNode } from 'react';
import type { GlyphComponent } from '../../core/glyphs.js';
import { measuredProperty } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { Icon } from '../icon/icon.js';
import { legendHooks as hooks } from './legend-hooks.js';

/** How an item is marked: a dot, a square or a line of its color, its glyph, or nothing. */
export type LegendMark = 'dot' | 'square' | 'line' | 'glyph' | 'none';

/** One entry of a legend. */
export interface LegendItem {
  /** Unique among the items. */
  id: string;
  /** What the mark stands for. The color is never the only sign: these words say it. */
  label: ReactNode;
  /** A number or words after the label, such as a count. */
  value?: ReactNode;
  /** The value is words in place of a number, drawn muted rather than strong. */
  isValueMuted?: boolean | undefined;
  /** Defaults to `glyph` with an `icon`, else `dot`. */
  mark?: LegendMark | undefined;
  /** The mark's color, in CSS; without one it takes the text color. */
  color?: string | undefined;
  /** The glyph of a `glyph` mark. */
  icon?: GlyphComponent | undefined;
}

/** `rows` stacks the items with their marks, texts and values aligned; `line` sets them side by side. */
export type LegendLayout = 'rows' | 'line';

export interface LegendProps extends BaseProps, RefProps<HTMLUListElement> {
  /** Names the list, such as "Layers". */
  label: string;
  items: readonly LegendItem[];
  /** Defaults to `rows`. */
  layout?: LegendLayout | undefined;
  /** Rows as wide as the room, rather than as wide as they need. */
  isFullWidth?: boolean | undefined;
}

function markOf(item: LegendItem): LegendMark {
  return item.mark ?? (item.icon ? 'glyph' : 'dot');
}

/**
 * A legend (UIC-LEGEND-1): a list named by `label` whose items each show a mark, their label and
 * an optional value. In `rows` the marks stand in one column, the labels start on one line and the
 * values end on one; in `line` the items stand side by side and wrap.
 */
export function Legend(props: LegendProps) {
  const { label, items, layout = 'rows', isFullWidth = false, className, id, ref } = props;
  return (
    <ul
      {...hooks.root({ className, props, data: { layout, 'full-width': isFullWidth } })}
      ref={ref}
      id={id}
      aria-label={label}
    >
      {items.map((item) => {
        const mark = markOf(item);
        const color = item.color ? measuredProperty('legend-color', item.color) : undefined;
        return (
          <li key={item.id} {...hooks.slot('item')}>
            <span {...hooks.slot('mark', { mark })} style={color} aria-hidden="true">
              {mark === 'glyph' && item.icon ? <Icon icon={item.icon} size="sm" /> : null}
            </span>
            <span {...hooks.slot('label')}>{item.label}</span>
            {item.value === undefined || item.value === null ? null : (
              <span {...hooks.slot('value', { muted: item.isValueMuted === true })}>
                {item.value}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
