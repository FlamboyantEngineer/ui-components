'use client';

import { useMemo } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings, dashboardStrings } from '../../core/strings/index.js';
import { summarizeNumbers } from '../../utils/summarize-numbers.js';
import type { ValueFormat } from './value-format.js';

interface ValueSummaryOptions {
  /** The drawn values, kept between renders; those that are not finite numbers are left out. */
  values: readonly number[];
  /** How many series are drawn. */
  series: number;
  format: ValueFormat;
  /** The chart's references, each already described, listed after the values. */
  references?: readonly string[] | undefined;
}

/** The text that describes drawn values: how many series and values, and the lowest and highest. */
export function useValueSummary(options: ValueSummaryOptions): string {
  const { values, series, format, references = [] } = options;
  const strings = useText(contentStrings, dashboardStrings);
  const summary = useMemo(() => summarizeNumbers(values), [values]);
  if (summary.count === 0) return strings.noData;
  const text = strings.chartSummary({
    series,
    values: summary.count,
    low: format.format(summary.min),
    high: format.format(summary.max),
  });
  if (references.length === 0) return text;
  return strings.chartSummaryReferences(text, references);
}
