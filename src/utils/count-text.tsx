'use client';

import type { ComponentProps } from 'react';
import { VisuallyHidden } from '../components/visually-hidden/visually-hidden.js';
import { useLocale } from '../primitives/index.js';
import { formatCount } from './count.js';

interface CountTextProps extends Omit<ComponentProps<'span'>, 'children'> {
  /** A number, drawn as digits in the provider's locale, or the count as it is drawn. */
  count: number | string;
  /** What a screen reader reads instead. */
  text: string;
}

/** A count drawn as digits for the eye and read as words. */
export function CountText({ count, text, ...props }: CountTextProps) {
  const { locale } = useLocale();
  return (
    <span {...props}>
      <span aria-hidden="true">
        {typeof count === 'number' ? formatCount(count, locale) : count}
      </span>
      <VisuallyHidden as="span">{text}</VisuallyHidden>
    </span>
  );
}
