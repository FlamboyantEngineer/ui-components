import { firstGrapheme, graphemes } from './graphemes.js';

/**
 * The initials for a display name: the first character of the first and last words of a name with
 * several words, otherwise the first two characters, upper-cased; `?` for a blank name. Characters are
 * user-perceived characters, so a leading emoji sequence stays whole.
 */
export function getInitials(name: string): string {
  const trimmed = name.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const first = words[0];
  const last = words.at(-1);
  if (first !== undefined && last !== undefined && words.length >= 2) {
    return (firstGrapheme(first) + firstGrapheme(last)).toUpperCase();
  }
  const [initial = '', second = ''] = graphemes(trimmed);
  return (initial + second).toUpperCase() || '?';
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
