'use client';

import { bookOpenPath } from '../../core/glyph-paths.js';
import {
  Animate,
  AnimatedGlyph,
  type AnimatedGlyphProps,
  useSvgId,
} from './tool-call-animated-glyph.js';

/** A point of a page, `u` across it from the spine and `y` down the view box. */
type PagePoint = readonly [u: number, y: number];

/** How wide a page is, from the spine to its outer edge. */
const pageWidth = 9;

/** How far a page standing up rises above the pages lying open, at its outer edge. */
const pageRise = 3;

/** The lifted page's angle at rest, from lying open on the right (0) to the left (π). */
const restAngle = (127 * Math.PI) / 180;

/** The right page of the open book glyph: its bottom edge from the spine out, two curves. */
const pageBottom: readonly PagePoint[] = [
  [0, 20.292],
  [1.592, 18.867],
  [3.695, 18],
  [6, 18],
  [7.052, 18],
  [8.062, 18.18],
  [9, 18.512],
];

/** Its top edge, from the outer edge back to the spine, two curves. */
const pageTop: readonly PagePoint[] = [
  [9, 4.262],
  [8.062, 3.93],
  [7.052, 3.75],
  [6, 3.75],
  [3.695, 3.75],
  [1.592, 4.617],
  [0, 6.042],
];

/** A number of a path, to two decimals without trailing zeros. */
function coordinate(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** The outline of the page turned `angle` about the spine, its outer edge rising as it stands. */
function pageOutline(angle: number): string {
  const across = Math.cos(angle);
  const lift = Math.sin(angle);
  const point = ([u, y]: PagePoint) =>
    `${coordinate(12 + u * across)} ${coordinate(y - (pageRise * u * lift) / pageWidth)}`;
  const curves = (edge: readonly PagePoint[]) =>
    `C${edge.slice(1, 4).map(point).join(' ')}C${edge.slice(4).map(point).join(' ')}`;
  return `M${point(pageBottom[0] ?? [0, 0])}${curves(pageBottom)}L${point(pageTop[0] ?? [0, 0])}${curves(pageTop)}Z`;
}

/** A turn of a page: when it starts and how long it takes, in seconds, and its angles. */
interface PageTurn {
  start: number;
  length: number;
  from: number;
  to: number;
}

/** How long the book rests, how long a whole turn takes and the pause after a turn, in seconds. */
const bookRest = 0.6;
const turnLength = 0.48;
const turnGap = 0.2;

/**
 * The turns of a loop: the lifted page lands on the left, three pages turn from right to left a
 * moment apart, then a new page rises to the rest pose.
 */
function pageTurns() {
  const steps: readonly Omit<PageTurn, 'start'>[] = [
    { length: 0.3, from: restAngle, to: Math.PI },
    { length: turnLength, from: 0, to: Math.PI },
    { length: turnLength, from: 0, to: Math.PI },
    { length: turnLength, from: 0, to: Math.PI },
    { length: 0.4, from: 0, to: restAngle },
  ];
  const turns: PageTurn[] = [];
  let time = bookRest;
  for (const [index, step] of steps.entries()) {
    turns.push({ start: time, ...step });
    time += step.length + (index < steps.length - 1 ? turnGap : 0);
  }
  return { turns, length: time };
}

/** A smooth start and stop over `progress` from 0 to 1. */
function smoothStep(progress: number): number {
  return progress * progress * (3 - 2 * progress);
}

/** Steps sampled per turn; the outline moves in straight steps between them. */
const turnSteps = 10;

/**
 * The lifted page's outlines over the loop and when each is reached. A new page lying open on
 * the right takes the place of one that landed on the left a moment after it, where both lie
 * flat on the book's own lines.
 */
function pageFrames() {
  const { turns, length } = pageTurns();
  const times = [0];
  const outlines = [pageOutline(restAngle)];
  for (const { start, length: turnTime, from, to } of turns) {
    if (start > (times.at(-1) ?? 0)) {
      times.push(start);
      outlines.push(outlines.at(-1) ?? '');
    }
    for (let step = 0; step <= turnSteps; step += 1) {
      times.push(start + (turnTime * step) / turnSteps + (step === 0 ? 0.002 : 0));
      outlines.push(pageOutline(from + (to - from) * smoothStep(step / turnSteps)));
    }
  }
  const keyTimes = times.map((time, index) =>
    index === times.length - 1 ? '1' : (time / length).toFixed(4),
  );
  return {
    values: outlines.join(';'),
    keyTimes: keyTimes.join(';'),
    dur: `${coordinate(length)}s`,
  };
}

const bookFrames = pageFrames();

/** The lifted page at rest, which is also the book's first frame. */
const restOutline = pageOutline(restAngle);

/** The lifted page's motion over the loop. */
function PageMotion() {
  return <Animate attributeName="d" {...bookFrames} repeatCount="indefinite" />;
}

/**
 * The open book reading: at rest a page stands lifted on the left; it lands, three pages turn
 * from right to left a moment apart, then a new page rises to the rest pose. The book's lines
 * behind the lifted page are hidden.
 */
export function AnimatedBookGlyph({ className, isStill }: AnimatedGlyphProps) {
  const maskId = useSvgId();
  return (
    <AnimatedGlyph name="book-open" className={className} isStill={isStill}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="#fff" stroke="none" />
          <path d={restOutline} fill="#000" stroke="#000" strokeWidth="2.5">
            <PageMotion />
          </path>
        </mask>
      </defs>
      <path d={bookOpenPath} mask={`url(#${maskId})`} />
      <path d={restOutline}>
        <PageMotion />
      </path>
    </AnimatedGlyph>
  );
}
