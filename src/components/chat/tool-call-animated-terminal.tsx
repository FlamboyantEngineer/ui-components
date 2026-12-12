'use client';

import {
  AnimatedGlyph,
  type AnimatedGlyphProps,
  forever,
  hold,
  keyTimes,
  useSvgId,
} from './tool-call-animated-glyph.js';

/** The terminal's 2.65 s loop: flicker, print, the prompt back from below, flicker. */
const terminalLoop = { dur: '2.65s', ...forever } as const;

/** How far below the first prompt its copy sits, the distance the printed lines scroll. */
const terminalScroll = 58.5;

/** The underscore's flicker before the terminal prints and after its prompt comes back. */
const flicker = {
  attributeName: 'opacity',
  values: '1;0;1;0;1;1;0;1;0;1',
  keyTimes: keyTimes(2.65, 0, 0.2, 0.4, 0.6, 0.8, 1.95, 2.1, 2.25, 2.4, 2.65),
  calcMode: 'discrete',
  ...terminalLoop,
} as const;

/** The caret and its underscore on the bottom of the frame, `below` units under the first. */
function TerminalPrompt({ below }: { below: number }) {
  return (
    <>
      <path d={`m5.25 ${12.75 + below} 3.75 3-3.75 3`} />
      <path d={`M11.25 ${18.75 + below}h5.25`}>
        <animate {...flicker} />
      </path>
    </>
  );
}

/**
 * The terminal printing: the underscore flickers on the bottom line of an empty frame, three
 * chunks of text scroll from the bottom to the top, the caret and the underscore come back into
 * view from below after a blank space, and the underscore flickers again. The frame fills the
 * view box; the prompt that arrives is a copy `terminalScroll` units below the first, so the loop
 * starts over where it ends.
 */
export function AnimatedTerminalGlyph({ className }: AnimatedGlyphProps) {
  const clipId = useSvgId();
  return (
    <AnimatedGlyph name="terminal" className={className}>
      <path d="M4 21.75h16a2.5 2.5 0 0 0 2.5-2.5V4.75A2.5 2.5 0 0 0 20 2.25H4a2.5 2.5 0 0 0-2.5 2.5v14.5a2.5 2.5 0 0 0 2.5 2.5Z" />
      <defs>
        <clipPath id={clipId}>
          <rect x="2.25" y="3.75" width="19.5" height="17.25" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values={`0 0;0 0;0 -${terminalScroll};0 -${terminalScroll}`}
            keyTimes={keyTimes(2.65, 0, 0.8, 1.95, 2.65)}
            calcMode="spline"
            keySplines={`${hold};0.4 0 0.2 1;${hold}`}
            {...terminalLoop}
          />
          <TerminalPrompt below={0} />
          <path
            d="M5.25 22.25h9M5.25 25.75h13M5.25 29.25h7.5M5.25 36.25h11.5M5.25 39.75h6M5.25 43.25h13M5.25 46.75h8.5M5.25 53.75h10M5.25 57.25h12.5M5.25 60.75h6.5"
            strokeWidth={1.25}
            strokeOpacity={0.7}
          />
          <TerminalPrompt below={terminalScroll} />
        </g>
      </g>
    </AnimatedGlyph>
  );
}
