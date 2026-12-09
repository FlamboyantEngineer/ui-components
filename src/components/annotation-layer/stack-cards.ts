// Places annotation cards in a margin beside their anchors without overlap (specs/ANNOTATION-LAYER.md).

import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';

/** A card to place: the top of its anchor in the margin (`null` when the anchor is gone) and its height. */
interface CardInput {
  id: Key;
  anchorTop: number | null;
  height: number;
}

/** Where a card goes, in pixels from the top of the margin. */
interface CardPlacement {
  id: Key;
  top: number;
  isOrphaned: boolean;
}

interface StackOptions {
  /** The card kept level with its anchor; the others move away from it. */
  currentKey: Key | null;
  /** Space kept between two cards, in pixels. */
  gap: number;
  /** What the cards before the current one do where they do not fit above it (`push` by default). */
  crowding?: CardCrowding | undefined;
}

/**
 * What the cards before the current one do where they do not fit between the margin's top and the
 * current card's anchor: start at the top and push the current card down (`push`), start above the
 * top (`overflow`), or overlap one another above the current card, each later one covering the one
 * before it but its first lines (`overlap`). With `overflow` and `overlap` the current card always
 * stays level with its anchor.
 */
export type CardCrowding = 'push' | 'overflow' | 'overlap';

/**
 * Stacks cards in the order of their anchors, each as close to its anchor as the cards before it
 * allow. The current card stays level with its anchor where the cards before it fit above it: they
 * move up from it, and the cards after it move down; where they do not fit, `crowding` says what
 * they do. Cards whose anchor is gone follow the others in their given order.
 */
export function stackAnnotationCards(
  cards: readonly CardInput[],
  { currentKey, gap, crowding = 'push' }: StackOptions,
): CardPlacement[] {
  const anchored = cards
    .filter((card) => card.anchorTop !== null)
    .sort((a, b) => requireDefined(a.anchorTop) - requireDefined(b.anchorTop));
  const tops = anchored.map((card) => requireDefined(card.anchorTop));
  const current = Math.max(
    0,
    anchored.findIndex((card) => card.id === currentKey),
  );
  for (let index = current - 1; index >= 0; index -= 1) {
    const below = requireDefined(tops[index + 1]) - gap - requireDefined(anchored[index]).height;
    tops[index] = Math.min(requireDefined(tops[index]), below);
  }
  const overlaps = crowding === 'overlap' && (tops[0] ?? 0) < 0;
  if (overlaps) overlapAbove(tops, anchored, { current, gap });
  // Downwards from the margin's top: cards that did not fit above the current one push it down.
  else if (crowding === 'push') tops[0] = Math.max(0, tops[0] ?? 0);
  for (let index = overlaps ? current + 1 : 1; index < anchored.length; index += 1) {
    const above =
      requireDefined(tops[index - 1]) + requireDefined(anchored[index - 1]).height + gap;
    tops[index] = Math.max(requireDefined(tops[index]), above);
  }
  const placements = anchored.map((card, index) => ({
    id: card.id,
    top: requireDefined(tops[index]),
    isOrphaned: false,
  }));
  let bottom = placements.reduce(
    (end, placement, index) =>
      Math.max(end, placement.top + requireDefined(anchored[index]).height + gap),
    0,
  );
  for (const card of cards) {
    if (card.anchorTop !== null) continue;
    placements.push({ id: card.id, top: bottom, isOrphaned: true });
    bottom += card.height + gap;
  }
  return placements;
}

/**
 * Spreads the cards before the current one evenly between the margin's top and the current card, each
 * no lower than its anchor, so each later one covers all but the first lines of the one before it.
 */
function overlapAbove(
  tops: number[],
  anchored: readonly CardInput[],
  { current, gap }: { current: number; gap: number },
): void {
  const step = Math.max(0, requireDefined(tops[current]) - gap) / current;
  for (let index = 0; index < current; index += 1) {
    tops[index] = Math.min(requireDefined(anchored[index]).anchorTop ?? 0, index * step);
  }
}
