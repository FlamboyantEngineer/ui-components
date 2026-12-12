'use client';

import { type ReactNode, useId } from 'react';
import { globeAltPath, wrenchPath } from '../../core/glyph-paths.js';
import type { GlyphName } from '../../core/glyph-types.js';
import { mergeClassNames } from '../../core/hooks.js';

/** The kinds of call whose glyph moves while the call runs. */
type AnimatedToolCallKind = 'read' | 'command' | 'search' | 'fetch' | 'other';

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

/** The terminal's 2 s loop: flicker, print, the prompt back from below, flicker. */
const terminalLoop = { dur: '2s', ...forever } as const;

/** How far below the first prompt its copy sits, the distance the printed lines scroll. */
const terminalScroll = 33;

/** The underscore's flicker before the terminal prints and after its prompt comes back. */
const flicker = {
  attributeName: 'opacity',
  values: '1;0;1;0;1;1;0;1;0;1',
  keyTimes: keyTimes(2, 0, 0.2, 0.4, 0.6, 0.8, 1.3, 1.45, 1.6, 1.75, 2),
  calcMode: 'discrete',
  ...terminalLoop,
} as const;

/** The caret and its underscore, `offset` units below the top prompt. */
function TerminalPrompt({ offset }: { offset: number }) {
  return (
    <>
      <path d={`m5.25 ${7.5 + offset} 3.75 3-3.75 3`} />
      <path d={`M11.25 ${13.5 + offset}h5.25`}>
        <animate {...flicker} />
      </path>
    </>
  );
}

/**
 * The terminal printing: the underscore flickers, lines of text race from the bottom to the top,
 * the caret and the underscore come back into view from below as the block's last line, and the
 * underscore flickers again. The frame fills the view box; the prompt that arrives is a copy
 * `terminalScroll` units below the first, so the loop starts over where it ends.
 */
function AnimatedTerminalGlyph({ className }: AnimatedGlyphProps) {
  const clipId = useSvgId();
  return (
    <AnimatedGlyph name="terminal" className={className}>
      <path d="M4 21.75h16a2.5 2.5 0 0 0 2.5-2.5V4.75A2.5 2.5 0 0 0 20 2.25H4a2.5 2.5 0 0 0-2.5 2.5v14.5a2.5 2.5 0 0 0 2.5 2.5Z" />
      <defs>
        <clipPath id={clipId}>
          <rect x="2.25" y="3" width="19.5" height="18" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values={`0 0;0 0;0 -${terminalScroll};0 -${terminalScroll}`}
            keyTimes={keyTimes(2, 0, 0.8, 1.3, 2)}
            calcMode="spline"
            keySplines={`${hold};0.4 0 0.2 1;${hold}`}
            {...terminalLoop}
          />
          <TerminalPrompt offset={0} />
          <path
            d="M5.25 18h9M5.25 21.5h13M5.25 25h7.5M5.25 28.5h11.5M5.25 32h6"
            strokeWidth={1.25}
            strokeOpacity={0.7}
          />
          <TerminalPrompt offset={terminalScroll} />
        </g>
      </g>
    </AnimatedGlyph>
  );
}

/** The magnifier's 3 s loop. */
const searchLoop = { dur: '3s', ...forever } as const;

/** The lines of text the magnifier reads. */
const searchText = 'M5 8h13M5 12h15M5 16h9';

/**
 * Places its children where the magnifier's lens is, centered on the lens: it shrinks toward the
 * text, moves around it and grows back. The lens, its masks and so the sharp text all follow it.
 */
function AtSearchLens({ children }: { children: ReactNode }) {
  return (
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
          {children}
        </g>
      </g>
    </g>
  );
}

/** A mask over the view box that shows `outside` everywhere and `inside` within the lens. */
function SearchLensMask({ id, inside, outside }: { id: string; inside: string; outside: string }) {
  return (
    <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
      <rect width="24" height="24" fill={outside} stroke="none" />
      <AtSearchLens>
        <circle r="6.75" fill={inside} stroke="none" />
      </AtSearchLens>
    </mask>
  );
}

/**
 * The magnifier reading: blurred lines of text appear behind it while it shrinks toward them, it
 * moves around the text, which is sharp inside the lens to show it is in focus, then it grows
 * back to its place while the text fades.
 */
function AnimatedSearchGlyph({ className }: AnimatedGlyphProps) {
  const blurId = useSvgId();
  const outsideId = `${blurId}-outside`;
  const insideId = `${blurId}-inside`;
  return (
    <AnimatedGlyph name="search" className={className}>
      <defs>
        <filter id={blurId} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="0.45" />
        </filter>
        <SearchLensMask id={outsideId} inside="#000" outside="#fff" />
        <SearchLensMask id={insideId} inside="#fff" outside="#000" />
      </defs>
      <g opacity="0">
        <animate
          attributeName="opacity"
          values="0;0;0.5;0.5;0;0"
          keyTimes={keyTimes(3, 0, 0.4, 0.9, 2.2, 2.7, 3)}
          {...searchLoop}
        />
        <path d={searchText} filter={`url(#${blurId})`} mask={`url(#${outsideId})`} />
      </g>
      <g opacity="0" mask={`url(#${insideId})`}>
        <animate
          attributeName="opacity"
          values="0;0;1;1;0;0"
          keyTimes={keyTimes(3, 0, 0.7, 0.9, 2.1, 2.3, 3)}
          {...searchLoop}
        />
        <path d={searchText} />
      </g>
      <AtSearchLens>
        <path
          transform="translate(-10.5 -10.5)"
          d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
        />
      </AtSearchLens>
    </AnimatedGlyph>
  );
}

/** The globe's 2.7 s loop: three links, each in transit for 0.7 s, 0.9 s apart. */
const globeLoop = { dur: '2.7s', ...forever } as const;

/**
 * The arcs a link travels: each leaves a place on the globe's front face, leaps out past its rim
 * and lands on the face again.
 */
const links = [
  'M8 13C4.5 0.5 19.5 0.5 16 10',
  'M16.5 12.5C25 17.5 17 26 11.5 16.5',
  'M10 16.5C-1.5 21 -2 4.5 9.5 9',
] as const;

/**
 * One link: a short stroke that runs along its arc, shown only while in transit, and thickest
 * halfway, as if it came toward the viewer.
 */
function Link({ arc, index }: { arc: string; index: number }) {
  const start = index * 0.9;
  const times = keyTimes(2.7, 0, start, start + 0.7, 2.7);
  return (
    <path d={arc} pathLength={1} strokeDasharray="0.35 2" opacity="0">
      <animate
        attributeName="stroke-dashoffset"
        values="0.35;0.35;-1;-1"
        keyTimes={times}
        calcMode="spline"
        keySplines={`${hold};0.35 0 0.65 1;${hold}`}
        {...globeLoop}
      />
      <animate
        attributeName="stroke-width"
        values="1;1;2.25;1;1"
        keyTimes={keyTimes(2.7, 0, start, start + 0.35, start + 0.7, 2.7)}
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
 * The globe, kept in its angled view, with links that leap from its front face toward the viewer
 * and land on it again, like messages sent, each seen only while it travels.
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

/** The document's 2.6 s loop: it breaks up, then assembles from the top down. */
const documentLoop = { dur: '2.6s', ...forever } as const;

/** A repeatable scatter in [0, 1) for the pixel at `index`, different for each `salt`. */
function scatter(index: number, salt: number): number {
  return ((index * 7919 + salt * 104_729) % 97) / 97;
}

/** The side of one pixel of the document, in view box units, and the grid's columns and rows. */
const pixel = 3;
const pixelColumns = 6;
const pixelRows = 7;

/**
 * Each pixel of the grid over the document, with the times it goes out (scattered, early in the
 * loop) and comes back (row by row from the top, a little scattered within its row).
 */
const documentPixels = Array.from({ length: pixelColumns * pixelRows }, (_, index) => {
  const row = Math.floor(index / pixelColumns);
  return {
    x: 3 + (index % pixelColumns) * pixel,
    y: 1.5 + row * pixel,
    times: keyTimes(
      2.6,
      0,
      0.45 + scatter(index, 1) * 0.3,
      0.95 + (row / pixelRows) * 0.9 + scatter(index, 2) * 0.25,
    ),
  };
});

/**
 * A document with lines of text and no badge box: it breaks up into pixels and vanishes, then
 * comes back as its pixels assemble from the top to the bottom, as if generated.
 */
function AnimatedFileTextGlyph({ className }: AnimatedGlyphProps) {
  const maskId = useSvgId();
  return (
    <AnimatedGlyph name="file-text" className={className}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <g fill="#fff" stroke="none" shapeRendering="crispEdges">
            {documentPixels.map(({ x, y, times }) => (
              <rect key={`${x} ${y}`} x={x} y={y} width={pixel + 0.1} height={pixel + 0.1}>
                <animate
                  attributeName="opacity"
                  values="1;0;1"
                  keyTimes={times}
                  calcMode="discrete"
                  {...documentLoop}
                />
              </rect>
            ))}
          </g>
        </mask>
      </defs>
      <path
        d="M5.25 2.25h9l4.5 4.5v15H5.25ZM14.25 2.25v4.5h4.5M8.25 11.25h7.5M8.25 14.25h7.5M8.25 17.25h4.5"
        mask={`url(#${maskId})`}
      />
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
  read: { name: 'file-text', Glyph: AnimatedFileTextGlyph },
  command: { name: 'terminal', Glyph: AnimatedTerminalGlyph },
  search: { name: 'search', Glyph: AnimatedSearchGlyph },
  fetch: { name: 'globe', Glyph: AnimatedGlobeGlyph },
  other: { name: 'wrench', Glyph: AnimatedWrenchGlyph },
};
