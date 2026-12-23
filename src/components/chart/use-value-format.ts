'use client';

import { useMemo } from 'react';
import { useLocale } from '../../primitives/index.js';
import { findSpan, getValueFormat, type ValueFormat } from './value-format.js';

/** `getValueFormat` in the reader's locale, for the values that `read` (kept between renders) finds. */
export function useValueFormat<S>(
  options: Intl.NumberFormatOptions | undefined,
  source: S,
  read: (source: S) => Iterable<unknown>,
): ValueFormat {
  const { locale } = useLocale();
  const span = useMemo(() => findSpan(read(source)), [source, read]);
  return getValueFormat(locale, options, span);
}
