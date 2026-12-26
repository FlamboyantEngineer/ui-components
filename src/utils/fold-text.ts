/**
 * The marks that are accents: those shared between scripts, the optional points of Hebrew, Arabic,
 * Syriac and Cyrillic, and the tone marks of Thai and Lao. The vowels of the Indic, Thai, Khmer and
 * other scripts are marks too, but dropping them would make other words of a word.
 */
const accentMarks =
  /(?=\p{M})[\p{Script=Inherited}\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Cyrillic}\u0E48-\u0E4B\u0EC8-\u0ECB]/gu;

/** What a reader without the letter's key types for a letter Unicode does not decompose. */
const undecomposedLetters: ReadonlyMap<string, string> = new Map([
  ['ł', 'l'],
  ['Ł', 'L'],
  ['ø', 'o'],
  ['Ø', 'O'],
  ['đ', 'd'],
  ['Đ', 'D'],
  ['ħ', 'h'],
  ['Ħ', 'H'],
  ['ŧ', 't'],
  ['Ŧ', 'T'],
  ['ı', 'i'],
  ['ß', 'ss'],
  ['ẞ', 'SS'],
]);
const undecomposedLetter = /[łŁøØđĐħĦŧŦıßẞ]/g;

/**
 * A text's base letters in their own case, decomposed: without its accents (`é` is `e`, written
 * whole or apart) and the strokes of its letters (`ł` is `l`), a dotless `ı` as `i` and `ß` as `ss`.
 */
export function toBaseLetters(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(accentMarks, '')
    .replaceAll(undecomposedLetter, (letter) => undecomposedLetters.get(letter) ?? letter);
}

/**
 * A text folded for comparison without case or accents, the same in every locale: its base letters
 * upper- and lower-cased. Lower-casing leaves a sigma that ends a word apart, as `ς` and not `σ`.
 */
export function foldText(text: string): string {
  return toBaseLetters(text).toUpperCase().toLowerCase().replaceAll('ς', 'σ');
}
