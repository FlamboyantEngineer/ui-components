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
 * The glyph of a call at work: its kind's animated glyph, for a kind that has one, unless the
 * animation is off, the provider replaced the kind's glyph or the reader asks for reduced motion;
 * else the library spinner.
 */
export function RunningKindGlyph({
  kind,
  kindGlyph,
  animates,
  className,
  spinnerSize,
}: RunningKindGlyphProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const animated = kind === 'edit' ? undefined : animatedKindGlyphs[kind];
  const isReplaced = useGlyph(animated?.name ?? 'wrench', kindGlyph) !== kindGlyph;
  if (!animated || !animates || prefersReducedMotion || isReplaced) {
    return <Spinner size={spinnerSize} className={className} />;
  }
  return <animated.Glyph className={className} />;
}
