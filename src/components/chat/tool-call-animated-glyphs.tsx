'use client';

import type { ReactNode } from 'react';
import { wrenchPath } from '../../core/glyph-paths.js';
import type { GlyphComponent, GlyphName } from '../../core/glyph-types.js';
import {
  BookOpenGlyph,
  EditGlyph,
  GlobeGlyph,
  SearchGlyph,
  TerminalGlyph,
  WrenchGlyph,
} from '../../core/glyphs.js';
import { AnimatedBookGlyph } from './tool-call-animated-book.js';
import { AnimatedGlobeGlyph } from './tool-call-animated-globe.js';
import {
  Animate,
  AnimatedGlyph,
  type AnimatedGlyphProps,
  AnimateTransform,
  ease,
  forever,
  hold,
  keyTimes,
  useSvgId,
} from './tool-call-animated-glyph.js';
import { AnimatedTerminalGlyph } from './tool-call-animated-terminal.js';
import type { ChatToolCallKind } from './tool-call-parts.js';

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
      <AnimateTransform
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
          <AnimateTransform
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
function AnimatedSearchGlyph({ className, isStill }: AnimatedGlyphProps) {
  const blurId = useSvgId();
  const outsideId = `${blurId}-outside`;
  const insideId = `${blurId}-inside`;
  return (
    <AnimatedGlyph name="search" className={className} isStill={isStill}>
      <defs>
        <filter id={blurId} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="0.45" />
        </filter>
        <SearchLensMask id={outsideId} inside="#000" outside="#fff" />
        <SearchLensMask id={insideId} inside="#fff" outside="#000" />
      </defs>
      <g opacity="0">
        <Animate
          attributeName="opacity"
          values="0;0;0.5;0.5;0;0"
          keyTimes={keyTimes(3, 0, 0.4, 0.9, 2.2, 2.7, 3)}
          {...searchLoop}
        />
        <path d={searchText} filter={`url(#${blurId})`} mask={`url(#${outsideId})`} />
      </g>
      <g opacity="0" mask={`url(#${insideId})`}>
        <Animate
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
function AnimatedFileDocumentGlyph({ className, isStill }: AnimatedGlyphProps) {
  const maskId = useSvgId();
  return (
    <AnimatedGlyph name="file-document" className={className} isStill={isStill}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <g fill="#fff" stroke="none" shapeRendering="crispEdges">
            {documentPixels.map(({ x, y, times }) => (
              <rect key={`${x} ${y}`} x={x} y={y} width={pixel + 0.1} height={pixel + 0.1}>
                <Animate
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

/** The wrench's 2.4 s loop: shrink, two swings about its jaw, grow back. */
const wrenchLoop = { dur: '2.4s', ...forever } as const;

/** The center of the wrench's jaw, the point it swings about as if turning a nut. */
const jaw = '17.25 6.75';

/**
 * The wrench at work: it shrinks a little, swings twice about its jaw as if turning a nut,
 * settles and grows back to its full size.
 */
function AnimatedWrenchGlyph({ className, isStill }: AnimatedGlyphProps) {
  return (
    <AnimatedGlyph name="wrench" className={className} isStill={isStill}>
      <g transform="translate(12 12)">
        <g>
          <AnimateTransform
            attributeName="transform"
            type="scale"
            values="1;0.8;0.8;1;1"
            keyTimes={keyTimes(2.4, 0, 0.35, 1.85, 2.2, 2.4)}
            calcMode="spline"
            keySplines={[ease, hold, ease, hold].join(';')}
            {...wrenchLoop}
          />
          <g transform="translate(-12 -12)">
            <g>
              <AnimateTransform
                attributeName="transform"
                type="rotate"
                values={[0, 0, -20, 6, -20, 6, 0, 0].map((angle) => `${angle} ${jaw}`).join(';')}
                keyTimes={keyTimes(2.4, 0, 0.35, 0.6, 0.9, 1.15, 1.45, 1.75, 2.4)}
                calcMode="spline"
                keySplines={[hold, ease, ease, ease, ease, ease, hold].join(';')}
                {...wrenchLoop}
              />
              <path d={wrenchPath} />
            </g>
          </g>
        </g>
      </g>
    </AnimatedGlyph>
  );
}

/**
 * The animated glyph of each kind, with the kind's still glyph and its name: a host that replaces
 * that glyph through the provider keeps its own, still, glyph. An edit writes a document, so it
 * shows the document being generated, as a read does.
 */
export const animatedKindGlyphs: Readonly<
  Record<
    ChatToolCallKind,
    { name: GlyphName; still: GlyphComponent; Glyph: (props: AnimatedGlyphProps) => ReactNode }
  >
> = {
  read: { name: 'book-open', still: BookOpenGlyph, Glyph: AnimatedBookGlyph },
  edit: { name: 'edit', still: EditGlyph, Glyph: AnimatedFileDocumentGlyph },
  command: { name: 'terminal', still: TerminalGlyph, Glyph: AnimatedTerminalGlyph },
  search: { name: 'search', still: SearchGlyph, Glyph: AnimatedSearchGlyph },
  fetch: { name: 'globe', still: GlobeGlyph, Glyph: AnimatedGlobeGlyph },
  other: { name: 'wrench', still: WrenchGlyph, Glyph: AnimatedWrenchGlyph },
};
