'use client';

import type { GlyphComponent } from '../../core/glyph-types.js';
import { Glyph, useGlyph } from '../../core/provider.js';
import { usePrefersReducedMotion } from '../../utils/prefers-reduced-motion.js';
import { Spinner, type SpinnerSize } from '../progress-bar/progress-bar.js';
import { animatedKindGlyphs } from './tool-call-animated-glyphs.js';
import type { ChatToolCallKind } from './tool-call-parts.js';

interface RunningKindGlyphProps {
  /** What the running call does. */
  kind: ChatToolCallKind;
  /** The kind's still glyph, which the provider may replace. */
  kindGlyph: GlyphComponent;
  /** Unless false, a kind with an animated glyph shows it in place of the spinner. */
  animates: boolean;
  className: string;
  /** The spinner's size where it shows. Defaults to the spinner's own. */
  spinnerSize?: SpinnerSize | undefined;
}

/**
 * The kind whose animated glyph shows: `kind`, unless there is none, `animates` is false, the
 * provider replaced the kind's glyph or the reader asks for reduced motion; else `undefined`.
 */
export function useAnimatedKind(
  kind: ChatToolCallKind | undefined,
  kindGlyph: GlyphComponent,
  animates: boolean,
): ChatToolCallKind | undefined {
  const prefersReducedMotion = usePrefersReducedMotion();
  const isReplaced = useGlyph(animatedKindGlyphs[kind ?? 'other'].name, kindGlyph) !== kindGlyph;
  return !kind || !animates || prefersReducedMotion || isReplaced ? undefined : kind;
}

/** The animated glyph of `kind`. */
export function AnimatedKindGlyph({
  kind,
  className,
}: {
  kind: ChatToolCallKind;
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

/**
 * The still glyph of `kind`: the first frame of its animated glyph, unless the kind is `edit`,
 * whose pencil stays, or the provider replaced its glyph; else its kind glyph.
 */
export function StillKindGlyph({
  kind,
  kindGlyph,
  className,
}: {
  kind: ChatToolCallKind;
  kindGlyph: GlyphComponent;
  className: string;
}) {
  const animated = animatedKindGlyphs[kind];
  const isReplaced = useGlyph(animated.name, kindGlyph) !== kindGlyph;
  // An edit keeps its pencil once done: its running glyph is the document's, not its own.
  if (kind === 'edit' || isReplaced) return <Glyph icon={kindGlyph} className={className} />;
  return <animated.Glyph className={className} isStill />;
}
