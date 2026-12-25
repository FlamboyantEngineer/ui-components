/**
 * The marks that are accents: those shared between scripts, the optional points of Hebrew, Arabic,
 * Syriac and Cyrillic, and the tone marks of Thai and Lao. The vowels of the Indic, Thai, Khmer and
 * other scripts are marks too, but dropping them would make other words of a word.
 */
export const accentMarks =
  /(?=\p{M})[\p{Script=Inherited}\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Cyrillic}\u0E48-\u0E4B\u0EC8-\u0ECB]/gu;

/**
 * A text folded for comparison without case or accents, the same in every locale: decomposed (NFD)
 * with its accents dropped, so `é` and `e` typed whole or apart match, then upper- and
 * lower-cased, so `ß` matches `SS`. Lower-casing leaves two letters apart: the capital `ẞ`, which
 * becomes `ß` and not `ss`, and a sigma that ends a word, which becomes `ς` and not `σ`.
 */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(accentMarks, '')
    .toUpperCase()
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .replaceAll('ς', 'σ');
}
