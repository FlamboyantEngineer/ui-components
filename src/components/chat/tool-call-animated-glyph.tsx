import { type ReactNode, useId } from 'react';
import type { GlyphName } from '../../core/glyph-types.js';
import { mergeClassNames } from '../../core/hooks.js';

export interface AnimatedGlyphProps {
  className?: string | undefined;
}

/**
 * An animated glyph: the drawn glyphs' 24 by 24 view box, 1.5 stroke and current color, moved by
 * SVG animation elements alone, so it needs no stylesheet or script.
 */
export function AnimatedGlyph({
  name,
  className,
  children,
}: AnimatedGlyphProps & { name: GlyphName; children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={mergeClassNames('ui-glyph', className)}
      data-glyph={name}
      data-animated="true"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Repeats an animation for as long as the glyph shows. */
export const forever = { repeatCount: 'indefinite' } as const;

/** `useId` without the characters an SVG reference cannot hold. */
export function useSvgId(): string {
  return `ui-glyph${useId().replaceAll(/[^\w-]/g, '')}`;
}

/** Times within a loop of `length` seconds, as SMIL `keyTimes` text. */
export function keyTimes(length: number, ...times: number[]): string {
  return times.map((time) => String(time / length)).join(';');
}

/** An ease in and out, the spline of a move that starts and ends at rest. */
export const ease = '0.45 0 0.55 1';
/** A constant pace, the spline of a hold. */
export const hold = '0 0 1 1';
