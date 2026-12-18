'use client';

import {
  Animate,
  AnimatedGlyph,
  type AnimatedGlyphProps,
  ease,
  forever,
  hold,
  keyTimes,
  useSvgId,
} from './tool-call-animated-glyph.js';

/** The globe's 2.7 s loop: three links, each in transit for 0.7 s, 0.9 s apart. */
const globeLoop = { dur: '2.7s', ...forever } as const;

/**
 * The arcs a link travels: each leaves an open cell of the globe's grid on its front face, leaps
 * out past its rim and lands in another.
 */
const links = [
  'M8.5 12.5C5 -1 19 -1 15.5 12.5',
  'M15.5 12.5C24 13 20.5 24 12 19',
  'M12 19C3.5 24 0 13 8.5 12.5',
] as const;

/**
 * One link: a short stroke that runs along its arc, shown only while in transit, and thickest
 * halfway, as if it came toward the viewer. Its `knockout` copy is a wider black stroke for the
 * mask that breaks the globe's lines around it.
 */
function Link({ arc, index, knockout }: { arc: string; index: number; knockout: boolean }) {
  const start = index * 0.9;
  const times = keyTimes(2.7, 0, start, start + 0.7, 2.7);
  return (
    <path
      d={arc}
      pathLength={1}
      strokeDasharray="0.35 2"
      opacity="0"
      stroke={knockout ? '#000' : undefined}
    >
      <Animate
        attributeName="stroke-dashoffset"
        values="0.35;0.35;-1;-1"
        keyTimes={times}
        calcMode="spline"
        keySplines={`${hold};0.35 0 0.65 1;${hold}`}
        {...globeLoop}
      />
      <Animate
        attributeName="stroke-width"
        values={knockout ? '3.5;3.5;4.75;3.5;3.5' : '1;1;2.25;1;1'}
        keyTimes={keyTimes(2.7, 0, start, start + 0.35, start + 0.7, 2.7)}
        {...globeLoop}
      />
      <Animate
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
 * Where each north-south line's curve pulls at the loop's start, a third and two thirds of the way
 * through its eased sweep: the base, so a still globe shows its lines where the motion starts.
 */
const meridianStarts = [0, 5.32, 18.68] as const;

/**
 * One north-south line of the turning globe: it sweeps across the face from the left edge to the
 * right, fastest through the middle, starting `index` thirds of a turn ahead of the first.
 */
function Meridian({ index }: { index: number }) {
  const control = meridianStarts[index] ?? 0;
  return (
    <path d={`M12 3C${control} 3 ${control} 21 12 21`}>
      <Animate
        attributeName="d"
        values="M12 3C0 3 0 21 12 21;M12 3C24 3 24 21 12 21"
        keyTimes="0;1"
        calcMode="spline"
        keySplines={ease}
        begin={`-${index * 0.9}s`}
        {...globeLoop}
      />
    </path>
  );
}

/**
 * The globe, kept in its angled view and turning, with links that leap from its front face
 * toward the viewer and land on it again, like messages sent, each seen only while it travels.
 * The globe's lines break around a passing link, so it reads as in front of them.
 */
export function AnimatedGlobeGlyph({ className, isStill }: AnimatedGlyphProps) {
  const maskId = useSvgId();
  return (
    <AnimatedGlyph name="globe" className={className} isStill={isStill}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="#fff" stroke="none" />
          {links.map((arc, index) => (
            <Link key={arc} arc={arc} index={index} knockout />
          ))}
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <path d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 3a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418" />
        {[0, 1, 2].map((index) => (
          <Meridian key={index} index={index} />
        ))}
      </g>
      {links.map((arc, index) => (
        <Link key={arc} arc={arc} index={index} knockout={false} />
      ))}
    </AnimatedGlyph>
  );
}
