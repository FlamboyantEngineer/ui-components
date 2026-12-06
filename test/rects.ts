// Complete DOMRects for tests that stub layout, so code under test reads every edge consistently
// instead of a partial object asserted to be a rect.

/** The edges a test knows; the rest follow from them, and anything unknown is 0. */
export interface BoxInit {
  readonly top?: number;
  readonly left?: number;
  readonly width?: number;
  readonly height?: number;
  readonly right?: number;
  readonly bottom?: number;
}

/** A rect whose edges agree with each other, built from the ones `init` gives. */
export function boxRect(init: BoxInit): DOMRect {
  const top = init.top ?? (init.bottom ?? 0) - (init.height ?? 0);
  const left = init.left ?? (init.right ?? 0) - (init.width ?? 0);
  const height = init.height ?? (init.bottom === undefined ? 0 : init.bottom - top);
  const width = init.width ?? (init.right === undefined ? 0 : init.right - left);
  const edges = {
    x: left,
    y: top,
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
  return { ...edges, toJSON: () => edges };
}

/** A DOMRectList holding `rects`, as `getClientRects` returns. */
export function rectList(rects: readonly DOMRect[]): DOMRectList {
  return Object.assign([...rects], { item: (index: number) => rects[index] ?? null });
}
