'use client';

import type { ReactNode } from 'react';
import { useTimeZone } from '../../core/clock.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, NativeProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { TruncationTooltip } from '../tooltip/tooltip.js';
import {
  type DescriptionFormatOptions,
  type DescriptionValue,
  formatDescriptionValue,
} from './format-description-value.js';

export type DescriptionListLayout = 'inline' | 'stacked';
export type DescriptionListColumns = 1 | 2 | 3 | 4;
/** How many of the list's columns a row covers; `full` covers the whole line. */
export type DescriptionRowSpan = DescriptionListColumns | 'full';

export interface DescriptionListProps
  extends
    BaseProps,
    Pick<NativeProps<'dl'>, 'hidden' | 'aria-label' | 'aria-labelledby'>,
    RefProps<HTMLDListElement> {
  /** `DescriptionRow` elements. */
  children?: ReactNode;
  /** `inline` puts labels and values on shared tracks; `stacked` puts values below labels. Defaults to `inline`. */
  layout?: DescriptionListLayout | undefined;
  /** How many columns of rows the stylesheet may lay out, from 1 to 4. Defaults to 1. */
  columns?: DescriptionListColumns | undefined;
}

/** The attributes a row forwards when the caller makes it a focus target. */
type RowAttributes = Pick<
  NativeProps<'div'>,
  | 'tabIndex'
  | 'onClick'
  | 'onKeyDown'
  | 'onContextMenu'
  | 'onFocus'
  | 'onBlur'
  | 'aria-label'
  | 'aria-describedby'
>;

export interface DescriptionRowProps extends RefProps<HTMLDivElement>, BaseProps, RowAttributes {
  /** The term. Shown as given, with no punctuation added. */
  label: ReactNode;
  /** The value. Zero and empty values are shown as given. */
  children?: ReactNode;
  /** A value to format for the provider's locale, shown when there are no children. */
  value?: DescriptionValue | undefined;
  /** `Intl` options for formatting `value` as a number, a date or a list. */
  formatOptions?: DescriptionFormatOptions | undefined;
  /** A second definition below the value. Nullish, boolean and empty-string values add none. */
  secondary?: ReactNode;
  /** How many of the list's columns the row covers. Defaults to 1. */
  span?: DescriptionRowSpan | undefined;
  /**
   * Keeps the value on one line, cut with an ellipsis to the row, and shows the whole value in a
   * tooltip while it is cut, as a truncated `Label` does. Off by default: a long value wraps.
   */
  truncate?: boolean | undefined;
}

const hooks = createHooks('description-list', ['row', 'label', 'value', 'secondary']);

/** Read-only label and value pairs in a native description list. */
export function DescriptionList({
  children,
  layout = 'inline',
  columns = 1,
  className,
  ...rest
}: DescriptionListProps) {
  return (
    <dl {...rest} {...hooks.root({ className, data: { layout, columns } })}>
      {children}
    </dl>
  );
}

/** One term with its value and an optional second definition, grouped in a `<div>`. */
export function DescriptionRow({
  label,
  children,
  value,
  formatOptions,
  secondary,
  span = 1,
  truncate,
  className,
  ...rest
}: DescriptionRowProps) {
  const { locale } = useLocale();
  const timeZone = useTimeZone();
  const strings = useText(commonStrings);
  const shown =
    children === undefined && value !== undefined
      ? formatDescriptionValue(value, {
          locale,
          timeZone,
          formatOptions,
          joinRange: strings.valueRange,
        })
      : children;
  return (
    <div {...rest} {...hooks.slot('row', { span, truncate }, className)}>
      <dt {...hooks.slot('label')}>{label}</dt>
      <dd {...hooks.slot('value')}>
        {truncate && !isEmptyNode(shown) ? <TruncationTooltip>{shown}</TruncationTooltip> : shown}
      </dd>
      {isEmptyNode(secondary) ? null : <dd {...hooks.slot('secondary')}>{secondary}</dd>}
    </div>
  );
}
