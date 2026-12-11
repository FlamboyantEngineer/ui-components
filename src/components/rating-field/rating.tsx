'use client';

import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, RefProps, Size } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { fieldStrings } from '../../core/strings/index.js';
import { clamp } from '../../utils/clamp.js';
import { warnInDevelopment } from '../../utils/warn-in-development.js';
import { ratingHooks as hooks } from './rating-field-hooks.js';
import { RatingGlyphs, type RatingIcons } from './rating-glyphs.js';

export type RatingSize = Extract<Size, 'sm' | 'md' | 'lg'>;

export interface RatingProps
  extends BaseProps, AriaLabellingProps, RatingIcons, RefProps<HTMLSpanElement> {
  /** The score, such as an average of 4.3; `null` or a non-finite number shows no rating. */
  value: number | null;
  /** The highest score, and how many glyphs are drawn: 5 by default, at most 10. */
  maxValue?: number | undefined;
  /**
   * Plain text that replaces the spoken score (`4.3 out of 5, 120 reviews`). Blank text keeps the
   * provider's `ratingValue` or `ratingNone` text.
   */
  valueLabel?: string | undefined;
  /** Glyph size. Defaults to `md`. */
  size?: RatingSize | undefined;
}

/** The most glyphs a rating draws: a scale longer than this is no longer read at a glance. */
const largestRatingMax = 10;

/**
 * The highest score a rating accepts: a whole number of glyphs from 1 to 10. Defaults to 5; a
 * larger `maxValue` is capped, with a warning in development.
 */
export function resolveRatingMax(maxValue: number | undefined): number {
  if (maxValue === undefined || !Number.isFinite(maxValue)) return 5;
  const max = Math.max(1, Math.round(maxValue));
  if (max <= largestRatingMax) return max;
  warnInDevelopment(
    `A rating's maxValue of ${String(maxValue)} is capped at ${String(largestRatingMax)} glyphs.`,
  );
  return largestRatingMax;
}

/**
 * A score shown as glyphs filled up to it, fractions included, such as an aggregate of reviews. It
 * is one image named by the score, so a reader hears `4.3 out of 5` once rather than each glyph.
 */
export function Rating({
  value,
  maxValue,
  valueLabel,
  icon,
  emptyIcon,
  size = 'md',
  className,
  ...rest
}: RatingProps) {
  const strings = useText(fieldStrings);
  const max = resolveRatingMax(maxValue);
  const score = value === null || !Number.isFinite(value) ? null : clamp(value, 0, max);
  const spoken =
    valueLabel?.trim() || (score === null ? strings.ratingNone : strings.ratingValue(score, max));
  return (
    <span
      {...rest}
      {...hooks.root({ className, data: { size, empty: score === null } })}
      role="img"
      aria-label={rest['aria-labelledby'] ? rest['aria-label'] : (rest['aria-label'] ?? spoken)}
    >
      <RatingGlyphs hooks={hooks} value={score} count={max} icon={icon} emptyIcon={emptyIcon} />
    </span>
  );
}
