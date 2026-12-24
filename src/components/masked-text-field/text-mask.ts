// Fixed token masks: a pattern of slots, each taking one accepted character, and literal
// separators between them. The raw value holds the accepted characters only; the formatted text
// writes them into the pattern, with each literal shown once a slot after it is filled.

import { toAsciiDigit } from '../../utils/ascii-digits.js';

/**
 * A letter in upper case, or as it is when its upper case is more than one letter (`ß`, `ﬃ`): a
 * slot holds one character.
 */
function toSlotUpperCase(character: string): string {
  const upper = character.toLocaleUpperCase();
  return Array.from(upper).length === 1 ? upper : character;
}

/** What one slot of a mask takes. */
export interface MaskToken {
  /** Tests one character. */
  pattern: RegExp;
  /** Rewrites an accepted character, such as to upper case. */
  transform?: ((character: string) => string) | undefined;
}

/**
 * The tokens a mask pattern reads: `9` a digit, `a` a letter, `A` a letter written in upper case
 * where that is one letter, and `*` a letter or a digit. Every other character is a literal; `\` makes the next one literal.
 */
export const defaultMaskTokens = {
  '9': { pattern: /^\d$/ },
  a: { pattern: /^\p{L}$/u },
  A: { pattern: /^\p{L}$/u, transform: toSlotUpperCase },
  '*': { pattern: /^[\p{L}\d]$/u },
} satisfies Readonly<Record<string, MaskToken>>;

/** One place of a mask: a slot with its token, or a literal character. */
type MaskPart = { token: MaskToken } | { literal: string };

/** A parsed mask pattern. */
export interface TextMask {
  parts: readonly MaskPart[];
  /** The number of slots: the length of a complete raw value. */
  size: number;
}

/** Reads a mask pattern with the given tokens. */
export function parseTextMask(
  pattern: string,
  tokens: Readonly<Record<string, MaskToken>> = defaultMaskTokens,
): TextMask {
  const parts: MaskPart[] = [];
  const characters = Array.from(pattern);
  for (let index = 0; index < characters.length; index++) {
    const character = characters[index] ?? '';
    const token = tokens[character];
    if (character === '\\' && index + 1 < characters.length) {
      index++;
      parts.push({ literal: characters[index] ?? '' });
    } else if (token) {
      // Each slot starts at the beginning of one character, regardless of the caller's lastIndex.
      const { pattern } = token;
      const independent =
        pattern.global || pattern.sticky ? { ...token, pattern: new RegExp(pattern) } : token;
      parts.push({ token: independent });
    } else parts.push({ literal: character });
  }
  return { parts, size: parts.filter((part) => 'token' in part).length };
}

/** What reading a text through the mask gives: its raw value, and the accepted characters it had. */
interface MaskReading {
  raw: string;
  /** The characters the slots took, and after the last slot those any slot of the mask would take. */
  accepted: number;
}

/** Whether any slot of the mask takes a character. */
function isTakenByAnySlot(character: string, mask: TextMask): boolean {
  return mask.parts.some((part) => 'token' in part && character.search(part.token.pattern) !== -1);
}

/**
 * Reads a text through the mask as `unmaskText` describes, and counts the characters past the last
 * slot that a slot would take, so an edit can tell whether it brought more than the mask holds.
 */
function readThroughMask(text: string, mask: TextMask): MaskReading {
  let place = 0;
  let raw = '';
  let accepted = 0;
  for (const typed of text) {
    const character = toAsciiDigit(typed);
    const part = mask.parts[place];
    if (part && 'literal' in part && (part.literal === typed || part.literal === character)) {
      place++;
      continue;
    }
    let slot = place;
    while (slot < mask.parts.length && 'literal' in (mask.parts[slot] ?? {})) slot++;
    const target = mask.parts[slot];
    if (!target || !('token' in target)) {
      if (isTakenByAnySlot(character, mask)) accepted++;
      place = mask.parts.length;
    } else if (character.search(target.token.pattern) !== -1) {
      raw += target.token.transform?.(character) ?? character;
      accepted++;
      place = slot + 1;
    }
  }
  return { raw, accepted };
}

/**
 * The raw value a text spells through the mask: each character that is the literal at its place
 * passes over it, each one the next slot accepts fills that slot, and any other is dropped. A
 * decimal digit of any script reads as its ASCII digit in a slot. A formatted text reads back to
 * its raw value, and so does the raw value itself.
 */
export function unmaskText(text: string, mask: TextMask): string {
  return readThroughMask(text, mask).raw;
}

/**
 * Whether inserting `inserted` in place of the selection between `before` and `after` brings more
 * accepted characters than the slots left free (UIC-MASKED-TEXT-FIELD-2.1): such an edit is refused
 * whole rather than cut. An insertion with no accepted character brings none.
 */
export function overfillsMask(
  edit: { before: string; inserted: string; after: string },
  mask: TextMask,
): boolean {
  const { before, inserted, after } = edit;
  const kept = Array.from(unmaskText(before + after, mask)).length;
  const brought =
    readThroughMask(before + inserted, mask).accepted - Array.from(unmaskText(before, mask)).length;
  return brought > 0 && kept + brought > mask.size;
}

/**
 * Whether replacing `removed` with `inserted` between `before` and `after` would drop an accepted
 * character the edit did not touch (UIC-MASKED-TEXT-FIELD-2.1): in a mask with slots of different
 * kinds, the characters after the edit move to slots of another kind, which would throw them away
 * (`K1A 0B1` in `A9A 9A9` losing `1` with the `K`). Such an edit is refused whole.
 */
export function dropsKeptCharacters(
  edit: { before: string; removed: string; inserted: string; after: string },
  mask: TextMask,
): boolean {
  const { before, removed, inserted, after } = edit;
  const count = (text: string) => Array.from(unmaskText(text, mask)).length;
  const kept = count(before);
  const following = count(before + removed + after) - count(before + removed);
  const brought = Math.max(0, readThroughMask(before + inserted, mask).accepted - kept);
  const expected = Math.min(mask.size, kept + brought + following);
  return count(before + inserted + after) < expected;
}

/**
 * The raw value of a value a host gives: read as raw when it is no longer than the mask's slots and
 * each character is one its slot accepts, in order, else as formatted text (`unmaskText`). A
 * literal that a slot also accepts, as `I` in `ID-AAA`, so stays a character of a raw value.
 */
export function readMaskValue(value: string, mask: TextMask): string {
  const characters = Array.from(value);
  if (characters.length <= mask.size) {
    const tokens = mask.parts.flatMap((part) => ('token' in part ? [part.token] : []));
    let raw = '';
    const isRaw = characters.every((given, index) => {
      const character = toAsciiDigit(given);
      const token = tokens[index];
      if (!token || character.search(token.pattern) === -1) return false;
      raw += token.transform?.(character) ?? character;
      return true;
    });
    if (isRaw) return raw;
  }
  return unmaskText(value, mask);
}

/**
 * The formatted text of a raw value: its characters in their slots, with each literal written once
 * a slot after it holds a character. Characters past the last slot are dropped.
 */
export function maskText(raw: string, mask: TextMask): string {
  const characters = Array.from(readMaskValue(raw, mask));
  let text = '';
  let pending = '';
  let filled = 0;
  for (const part of mask.parts) {
    if (filled === characters.length) break;
    if ('literal' in part) pending += part.literal;
    else {
      text += pending + (characters[filled] ?? '');
      pending = '';
      filled++;
    }
  }
  return text;
}

/** The mask written with a placeholder character in each slot, such as `(___) ___-____`. */
export function maskPlaceholder(mask: TextMask, character = '_'): string {
  return mask.parts.map((part) => ('literal' in part ? part.literal : character)).join('');
}

/** Whether a raw value fills every slot. */
export function isMaskComplete(raw: string, mask: TextMask): boolean {
  return Array.from(raw).length === mask.size;
}

/** Whether a token takes a digit and no letter, probed with a few characters. */
function takesDigitsOnly(token: MaskToken): boolean {
  return (
    '5'.search(token.pattern) !== -1 &&
    !['a', 'f', 'x', 'A'].some((letter) => letter.search(token.pattern) !== -1)
  );
}

/** Whether every slot takes digits only, so a numeric keyboard suits the field. */
export function isNumericMask(mask: TextMask): boolean {
  return mask.parts.every((part) => 'literal' in part || takesDigitsOnly(part.token));
}

/**
 * The formatted text and caret after Backspace (`direction` -1) next to literals, or Delete (1), at
 * a collapsed caret. Either key removes the nearest slot character past the literals, never a
 * literal, which would only come back. Delete leaves the caret where it was, since the text before
 * it stays. A removal that would drop a later character (`dropsKeptCharacters`) leaves the value
 * and the caret as they were. `null` when Backspace has a slot character to remove itself, or a key nothing at all.
 */
export function deleteAcrossLiterals(
  text: string,
  caret: number,
  { direction, mask }: { direction: 1 | -1; mask: TextMask },
): { raw: string; caret: number } | null {
  const isLiteralAt = (index: number) => 'literal' in (mask.parts[index] ?? { token: null });
  // The control counts UTF-16 code units, while one mask part holds one Unicode code point.
  const characters = Array.from(text);
  const place = Array.from(text.slice(0, caret)).length;
  let index = direction === -1 ? place - 1 : place;
  if (index < 0 || index >= characters.length) return null;
  if (direction === -1 && !isLiteralAt(index)) return null;
  while (index >= 0 && index < characters.length && isLiteralAt(index)) index += direction;
  if (index < 0 || index >= characters.length) return null;
  const prefix = characters.slice(0, index).join('');
  const edit = {
    before: prefix,
    removed: characters[index] ?? '',
    inserted: '',
    after: characters.slice(index + 1).join(''),
  };
  // A removal that would move later characters into slots that refuse them changes nothing.
  if (dropsKeptCharacters(edit, mask)) return { raw: unmaskText(text, mask), caret };
  const raw = unmaskText(prefix + edit.after, mask);
  if (direction === 1) return { raw, caret: Math.min(caret, maskText(raw, mask).length) };
  return { raw, caret: maskText(unmaskText(prefix, mask), mask).length };
}
