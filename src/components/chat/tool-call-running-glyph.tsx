'use client';

import type { GlyphComponent } from '../../core/glyph-types.js';
import { useGlyph } from '../../core/provider.js';
import { usePrefersReducedMotion } from '../../utils/prefers-reduced-motion.js';
import { Spinner, type SpinnerSize } from '../progress-bar/progress-bar.js';
import { animatedKindGlyphs, type AnimatedToolCallKind } from './tool-call-animated-glyphs.js';

interface RunningKindGlyphProps {
  /** What the running call does. */
  kind: AnimatedToolCallKind | 'edit';
  /** The kind's still glyph, which the provider may replace. */
  kindGlyph: GlyphComponent;
  /** Unless false, a kind with an animated glyph shows it in place of the spinner. */
  animates: boolean;
  className: string;
  /** The spinner's size where it shows. Defaults to the spinner's own. */
  spinnerSize?: SpinnerSize | undefined;
}

/**
 * The kind whose animated glyph shows: `kind`, when it has one, unless `animates` is false, the
 * provider replaced the kind's glyph or the reader asks for reduced motion; else `undefined`.
 */
export function useAnimatedKind(
  kind: AnimatedToolCallKind | 'edit',
  kindGlyph: GlyphComponent,
  animates: boolean,
): AnimatedToolCallKind | undefined {
  const prefersReducedMotion = usePrefersReducedMotion();
  const animated = kind === 'edit' ? undefined : animatedKindGlyphs[kind];
  const isReplaced = useGlyph(animated?.name ?? 'wrench', kindGlyph) !== kindGlyph;
  return kind === 'edit' || !animates || prefersReducedMotion || isReplaced ? undefined : kind;
}

/** The animated glyph of `kind`. */
export function AnimatedKindGlyph({
  kind,
  className,
}: {
  kind: AnimatedToolCallKind;
  className: string;
}) {
  const animated = animatedKindGlyphs[kind];
  return <animated.Glyph className={className} />;
}

/**
 * The glyph of a call at work: its kind's animated glyph ({@link useAnimatedKind}), else the
 * library spinner.
 */
export function RunningKindGlyph({
  kind,
  kindGlyph,
  animates,
  className,
  spinnerSize,
}: RunningKindGlyphProps) {
  const animated = useAnimatedKind(kind, kindGlyph, animates);
  if (!animated) return <Spinner size={spinnerSize} className={className} />;
  return <AnimatedKindGlyph kind={animated} className={className} />;
}
