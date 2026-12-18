'use client';

import { createContext, type ReactNode, type SVGProps, useContext, useId } from 'react';
import type { GlyphName } from '../../core/glyph-types.js';
import { mergeClassNames } from '../../core/hooks.js';

export interface AnimatedGlyphProps {
  className?: string | undefined;
  /** Draws the animation's first frame, without motion. Defaults to `false`. */
  isStill?: boolean | undefined;
}

/** Whether the glyph being drawn holds its first frame. */
const StillContext = createContext(false);

/**
 * An animated glyph, or its first frame when `isStill`: the drawn glyphs' 24 by 24 view box, 1.5 stroke and current color, moved by
 * SVG animation elements alone, so it needs no stylesheet or script.
 */
export function AnimatedGlyph({
  name,
  className,
  isStill = false,
  children,
}: AnimatedGlyphProps & { name: GlyphName; children: ReactNode }) {
  return (
    <StillContext value={isStill}>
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
        data-animated={isStill ? undefined : 'true'}
        aria-hidden="true"
        focusable="false"
      >
        {children}
      </svg>
    </StillContext>
  );
}

/**
 * An SVG `animate` element, left out of a still glyph so that it shows the base values: every
 * animated glyph draws its first frame as its base.
 */
export function Animate(props: SVGProps<SVGAnimateElement>) {
  return useContext(StillContext) ? null : <animate {...props} />;
}

/** An SVG `animateTransform` element, left out of a still glyph, as {@link Animate}. */
export function AnimateTransform(props: SVGProps<SVGAnimateTransformElement>) {
  return useContext(StillContext) ? null : <animateTransform {...props} />;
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
