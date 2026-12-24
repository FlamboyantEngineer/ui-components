import { graphemes } from './graphemes.js';

/** The longest grapheme prefix fitting in `room` UTF-16 units, as native text limits count. */
export function fitText(text: string, room: number): string {
  if (text.length <= room) return text;
  let length = 0;
  for (const character of graphemes(text)) {
    if (length + character.length > room) break;
    length += character.length;
  }
  return text.slice(0, length);
}
