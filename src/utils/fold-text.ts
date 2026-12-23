const marks = /\p{M}/gu;

/**
 * A text folded for comparison without case or accents, the same in every locale: decomposed (NFD)
 * with its combining marks dropped, so `é` and `e` typed whole or apart match, then upper- and
 * lower-cased, so `ß` matches `SS`. Lower-casing leaves two letters apart: the capital `ẞ`, which
 * becomes `ß` and not `ss`, and a sigma that ends a word, which becomes `ς` and not `σ`.
 */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(marks, '')
    .toUpperCase()
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .replaceAll('ς', 'σ');
}
