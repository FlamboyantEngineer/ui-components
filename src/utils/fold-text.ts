const marks = /\p{M}/gu;

/**
 * A text folded for comparison without case or accents, the same in every locale: decomposed (NFD)
 * with its combining marks dropped, so `é` and `e` typed whole or apart match, then upper- and
 * lower-cased, so `ß` matches `SS` and a final `ς` matches `σ`.
 */
export function foldText(text: string): string {
  return text.normalize('NFD').replaceAll(marks, '').toUpperCase().toLowerCase();
}
