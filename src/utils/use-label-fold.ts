'use client';

import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { listenFontsLoaded } from './listen-fonts-loaded.js';
import { useLatest } from './use-latest.js';
import { useRoomGrowth } from './use-room-growth.js';

/** Sub-pixel rounding the measurements may differ by without the room changing. */
const tolerance = 1;

interface LabelFoldOptions {
  /** `false` keeps the labels and measures nothing. */
  isActive: boolean;
  /** The width the element needs to show every label whole, while its labels show. */
  measureNeed: (element: HTMLElement) => number;
  /** The width it has. */
  measureRoom: (element: HTMLElement) => number;
  /** What sets the labels' width while they are not drawn: what they say, and how large. */
  describe: (element: HTMLElement) => string;
  /** The box whose growing surroundings may give room it does not show itself. */
  findBox: (element: HTMLElement) => Element | null;
}

interface LabelFold {
  isFolded: boolean;
  measure: () => void;
}

/**
 * Whether an element folds its labels away, and the `measure` that decides it, for the caller to
 * call when a size or a text may have changed. The labels fold once they need more width than there
 * is, and stay folded until that width is back, so folding cannot undo itself. Other labels, a
 * loaded font, or more room around a box as wide as its content may let them fit without that: they
 * are drawn and measured again, before the browser paints.
 */
export function useLabelFold(
  ref: RefObject<HTMLElement | null>,
  options: LabelFoldOptions,
): LabelFold {
  const { isActive, measureNeed, measureRoom, describe, findBox } = options;
  // The width the labels needed when they folded; null while they show.
  const [needed, setNeeded] = useState<number | null>(null);
  const isFolded = needed !== null;
  /** What the element said once its labels were folded; null while they show. */
  const foldedLabels = useRef<string | null>(null);
  const showLabels = useCallback(() => setNeeded(null), []);
  const decideRef = useLatest(() => {
    const element = ref.current;
    if (!element || !isActive) return;
    const room = measureRoom(element) + tolerance;
    if (needed === null) {
      foldedLabels.current = null;
      const need = measureNeed(element);
      if (need > room) setNeeded(need);
      return;
    }
    const labels = describe(element);
    foldedLabels.current ??= labels;
    if (foldedLabels.current !== labels || room >= needed) showLabels();
  });
  const measure = useCallback(() => decideRef.current(), [decideRef]);

  // At mount, once the labels fold, and at once when they come back.
  useLayoutEffect(measure, [isFolded, isActive, measure]);
  // Every label's width changes with the font it is drawn in.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !isActive) return undefined;
    return listenFontsLoaded(element, () => {
      showLabels();
      measure();
    });
  }, [isActive, measure, ref, showLabels]);
  useRoomGrowth(() => ref.current && findBox(ref.current), {
    isActive: isActive && isFolded,
    onGrow: showLabels,
  });
  return { isFolded: isActive && isFolded, measure };
}
