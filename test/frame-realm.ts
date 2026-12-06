// A same-origin frame's globals, for values made by another window's constructors (a `Date`, a
// `URL`), as a host rendering into a frame or popup passes them.

import { onTestFinished } from 'vitest';

/** The globals of a new same-origin frame, removed when the test finishes. */
export function createFrameRealm(): Window & typeof globalThis {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  onTestFinished(() => frame.remove());
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an attached same-origin frame's contentWindow is a whole window with its own globals.
  return frame.contentWindow as Window & typeof globalThis;
}
