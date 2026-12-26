'use client';

import {
  createContext,
  type ReactNode,
  type SVGProps,
  useContext,
  useEffect,
  useId,
  useRef,
} from 'react';
import type { GlyphName } from '../../core/glyph-types.js';
import { mergeClassNames } from '../../core/hooks.js';
import { getOwnerWindow } from '../../utils/owner-window.js';

export interface AnimatedGlyphProps {
  className?: string | undefined;
  /** Draws the animation's first frame, without motion. Defaults to `false`. */
  isStill?: boolean | undefined;
}

/** Whether the glyph being drawn holds its first frame. */
const StillContext = createContext(false);

/**
 * Pauses a moving glyph while it is out of view: the browser works on SVG animation elements in
 * every frame, seen or not. One that comes into view goes on from where it paused.
 */
function useRestOutOfView(isMoving: boolean) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg || !isMoving || typeof svg.pauseAnimations !== 'function') return undefined;
    const { IntersectionObserver: Observer } = getOwnerWindow(svg);
    if (typeof Observer !== 'function') return undefined;
    const observer = new Observer((entries) => {
      if (entries.at(-1)?.isIntersecting) svg.unpauseAnimations();
      else svg.pauseAnimations();
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [isMoving]);
  return ref;
}

/**
 * An animated glyph, or its first frame when `isStill`: the drawn glyphs' 24 by 24 view box, 1.5 stroke and current color, moved by
 * SVG animation elements alone, so it needs no stylesheet, and at rest while it is out of view.
 */
export function AnimatedGlyph({
  name,
  className,
  isStill = false,
  children,
}: AnimatedGlyphProps & { name: GlyphName; children: ReactNode }) {
  const ref = useRestOutOfView(!isStill);
  return (
    <StillContext value={isStill}>
      <svg
        ref={ref}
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
