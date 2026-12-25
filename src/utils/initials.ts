import { firstGrapheme, graphemes } from './graphemes.js';

/** A character no initial is made of: punctuation, a space or an invisible mark. */
const unwrittenInitial = /^[\p{P}\p{Z}\p{C}]/u;

/** The first two characters, without punctuation and invisible marks unless `text` holds nothing else. */
function takeTwo(text: string): string {
  const characters = [...graphemes(text)];
  const written = characters.filter((character) => !unwrittenInitial.test(character));
  return (written.length > 0 ? written : characters).slice(0, 2).join('').toUpperCase();
}

/**
 * The initials for a display name: the first letter or digit of its first and last words, or the
 * first two characters of a name of one word, upper-cased; `?` for a blank name. A word without a
 * letter or a digit (an emoji, a dash) counts only in a name that has no other. Characters are
 * user-perceived characters, so an emoji sequence stays whole.
 */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const named = words.filter((word) => getLeadingLetter(word) !== undefined);
  const [first, ...rest] = named.length > 0 ? named : words;
  const last = rest.at(-1);
  if (first === undefined) return '?';
  if (last === undefined) return takeTwo(first);
  return toInitial(first) + toInitial(last);
}

/** A word's first letter or digit, else its first character. */
function toInitial(word: string): string {
  return getLeadingLetter(word) ?? firstGrapheme(word).toUpperCase();
}

/**
 * The first letter or digit of `name` in any script, upper-cased, skipping leading symbols, emoji
 * and punctuation; `undefined` when the name has none. The letter is a whole user-perceived
 * character, so a letter with combining marks stays whole, and one whose capital is two letters,
 * such as `ß`, keeps its own form.
 */
export function getLeadingLetter(name: string): string | undefined {
  for (const letter of graphemes(name)) {
    if (!/^[\p{L}\p{N}]/u.test(letter)) continue;
    const capital = letter.toUpperCase();
    const [, second] = graphemes(capital);
    return second === undefined ? capital : letter;
  }
  return undefined;
}
