'use client';

import { type ReactNode, useId } from 'react';
import { globeAltPath, wrenchPath } from '../../core/glyph-paths.js';
import type { GlyphName } from '../../core/glyph-types.js';
import { mergeClassNames } from '../../core/hooks.js';

/** The kinds of call whose glyph moves while the call runs. */
type AnimatedToolCallKind = 'command' | 'search' | 'fetch' | 'other';

interface AnimatedGlyphProps {
  className?: string | undefined;
}

/**
 * An animated glyph: the drawn glyphs' 24 by 24 view box, 1.5 stroke and current color, moved by
 * SVG animation elements alone, so it needs no stylesheet or script.
 */
function AnimatedGlyph({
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
const forever = { repeatCount: 'indefinite' } as const;

/** `useId` without the characters an SVG reference cannot hold. */
function useSvgId(): string {
  return `ui-glyph${useId().replaceAll(/[^\w-]/g, '')}`;
}

/** Times within a loop of `length` seconds, as SMIL `keyTimes` text. */
function keyTimes(length: number, ...times: number[]): string {
  return times.map((time) => String(time / length)).join(';');
}

/** An ease in and out, the spline of a move that starts and ends at rest. */
const ease = '0.45 0 0.55 1';
/** A constant pace, the spline of a hold. */
const hold = '0 0 1 1';

/** The terminal's loop: flicker, print, the prompt back from below, flicker. */
const terminalLoop = { dur: '2.8s', ...forever } as const;

/** The underscore's flicker before the terminal prints and after its prompt comes back. */
const flicker = {
  attributeName: 'opacity',
  values: '1;0;1;0;1;1;0;1;0;1',
  keyTimes: keyTimes(2.8, 0, 0.2, 0.4, 0.6, 0.8, 2.2, 2.35, 2.5, 2.65, 2.8),
  calcMode: 'discrete',
  ...terminalLoop,
} as const;

/**
 * The terminal printing: the underscore flickers, lines of text pass quickly from the bottom to the
 * top, the caret and the underscore come back into view from below as the block's last line, and
 * the underscore flickers again. The prompt that arrives is a copy 27 units below the first, so
 * the loop starts over where it ends.
 */
function AnimatedTerminalGlyph({ className }: AnimatedGlyphProps) {
  const clipId = useSvgId();
  return (
    <AnimatedGlyph name="terminal" className={className}>
      <path d="M5.25 20.25h13.5A2.25 2.25 0 0 0 21 18V6a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 6v12a2.25 2.25 0 0 0 2.25 2.25Z" />
      <defs>
        <clipPath id={clipId}>
          <rect x="3.75" y="4.5" width="16.5" height="15" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 0;0 0;0 -27;0 -27"
            keyTimes={keyTimes(2.8, 0, 0.8, 2.2, 2.8)}
            calcMode="spline"
            keySplines={`${hold};0.3 0 0.2 1;${hold}`}
            {...terminalLoop}
          />
          <path d="m6.75 7.5 3 2.25-3 2.25" />
          <path d="M11.25 12h3">
            <animate {...flicker} />
          </path>
          <path
            d="M6.75 22.5h7.5M6.75 26.5h10.5M6.75 30.5h6"
            strokeWidth={1.25}
            strokeOpacity={0.7}
          />
          <path d="m6.75 34.5 3 2.25-3 2.25" />
          <path d="M11.25 39h3">
            <animate {...flicker} />
          </path>
        </g>
      </g>
    </AnimatedGlyph>
  );
}

/** The magnifier's 3 s loop. */
const searchLoop = { dur: '3s', ...forever } as const;

/**
 * The magnifier reading: blurred lines of text appear behind it while it shrinks toward them, it
 * moves around the text, then it grows back to its place while the text fades.
 */
function AnimatedSearchGlyph({ className }: AnimatedGlyphProps) {
  const blurId = useSvgId();
  return (
    <AnimatedGlyph name="search" className={className}>
      <defs>
        <filter id={blurId} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="0.45" />
        </filter>
      </defs>
      <path d="M5 8h13M5 12h15M5 16h9" filter={`url(#${blurId})`} opacity="0">
        <animate
          attributeName="opacity"
          values="0;0;0.5;0.5;0;0"
          keyTimes={keyTimes(3, 0, 0.4, 0.9, 2.2, 2.7, 3)}
          {...searchLoop}
        />
      </path>
      <g>
        <animateTransform
          attributeName="transform"
          type="translate"
          values="0 0;0 0;-3 -2.5;4 -2.5;3 1.5;-2.5 5;0 0;0 0"
          keyTimes={keyTimes(3, 0, 0.4, 0.9, 1.3, 1.6, 1.9, 2.6, 3)}
          calcMode="spline"
          keySplines={[hold, ease, ease, ease, ease, ease, hold].join(';')}
          {...searchLoop}
        />
        <g transform="translate(10.5 10.5)">
          <g>
            <animateTransform
              attributeName="transform"
              type="scale"
              values="1;1;0.55;0.55;1;1"
              keyTimes={keyTimes(3, 0, 0.4, 0.9, 2.1, 2.6, 3)}
              calcMode="spline"
              keySplines={[hold, ease, hold, ease, hold].join(';')}
              {...searchLoop}
            />
            <path
              transform="translate(-10.5 -10.5)"
              d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
            />
          </g>
        </g>
      </g>
    </AnimatedGlyph>
  );
}

/** The globe's 2.7 s loop: three links, each in transit for 0.7 s, 0.9 s apart. */
const globeLoop = { dur: '2.7s', ...forever } as const;

/** The arcs a link travels between two places on the globe, each leaving its outline. */
const links = [
  'M5 9.5C7 1.5 17 1.5 19 9.5',
  'M19.5 15C21.5 21 14 23.5 9 20',
  'M4 15.5C0.5 11 3 4.5 9 3.5',
] as const;

/** One link: a short stroke that runs along its arc, shown only while in transit. */
function Link({ arc, index }: { arc: string; index: number }) {
  const start = index * 0.9;
  const times = keyTimes(2.7, 0, start, start + 0.7, 2.7);
  return (
    <path d={arc} pathLength={1} strokeDasharray="0.45 2" opacity="0">
      <animate
        attributeName="stroke-dashoffset"
        values="0.45;0.45;-1;-1"
        keyTimes={times}
        {...globeLoop}
      />
      <animate
        attributeName="opacity"
        values="0;1;0;0"
        keyTimes={times}
        calcMode="discrete"
        {...globeLoop}
      />
    </path>
  );
}

/**
 * The globe, kept in its angled view, with links that jump between places on it like messages
 * sent, each seen only while it travels.
 */
function AnimatedGlobeGlyph({ className }: AnimatedGlyphProps) {
  return (
    <AnimatedGlyph name="globe" className={className}>
      <path d={globeAltPath} />
      {links.map((arc, index) => (
        <Link key={arc} arc={arc} index={index} />
      ))}
    </AnimatedGlyph>
  );
}

/** The wrench holding still while a small hex nut by its handle turns. */
function AnimatedWrenchGlyph({ className }: AnimatedGlyphProps) {
  return (
    <AnimatedGlyph name="wrench" className={className}>
      <path d={wrenchPath} />
      <g strokeWidth={1.25}>
        <path d="M18 14.2l2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z">
          <animateTransform
            attributeName="transform"
            type="rotate"
            values="0 18 17.2;60 18 17.2"
            dur="1.2s"
            {...forever}
          />
        </path>
        <circle cx="18" cy="17.2" r="0.9" />
      </g>
    </AnimatedGlyph>
  );
}

/**
 * The animated glyph of each kind that has one, with the name of the drawn glyph it stands for:
 * a host that replaces that glyph through the provider keeps its own, still, glyph.
 */
export const animatedKindGlyphs: Readonly<
  Record<AnimatedToolCallKind, { name: GlyphName; Glyph: (props: AnimatedGlyphProps) => ReactNode }>
> = {
  command: { name: 'terminal', Glyph: AnimatedTerminalGlyph },
  search: { name: 'search', Glyph: AnimatedSearchGlyph },
  fetch: { name: 'globe', Glyph: AnimatedGlobeGlyph },
  other: { name: 'wrench', Glyph: AnimatedWrenchGlyph },
};
