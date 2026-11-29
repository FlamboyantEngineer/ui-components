// Fixed token masks: a pattern of slots, each taking one accepted character, and literal
// separators between them. The raw value holds the accepted characters only; the formatted text
// writes them into the pattern, with each literal shown once a slot after it is filled.

/** What one slot of a mask takes. */
export interface MaskToken {
  /** Tests one character. */
  pattern: RegExp;
  /** Rewrites an accepted character, such as to upper case. */
  transform?: ((character: string) => string) | undefined;
}

/** An upper-case letter still occupies one slot, even when Unicode expands its upper case. */
function uppercaseMaskLetter(character: string): string {
  const upper = character.toLocaleUpperCase();
  return [...upper].length === 1 ? upper : character;
}

/**
 * The tokens a mask pattern reads: `9` a digit, `a` a letter, `A` a letter written in upper case,
 * and `*` a letter or a digit. Every other character is a literal; `\` makes the next one literal.
 */
export const defaultMaskTokens: Readonly<Record<string, MaskToken>> = {
  '9': { pattern: /^\d$/ },
  a: { pattern: /^\p{L}$/u },
  A: { pattern: /^\p{L}$/u, transform: uppercaseMaskLetter },
  '*': { pattern: /^[\p{L}\d]$/u },
};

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
  const characters = [...pattern];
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

/**
 * The raw value a text spells through the mask: each character that is the literal at its place
 * passes over it, each one the next slot accepts fills that slot, and any other is dropped. A
 * formatted text reads back to its raw value, and so does the raw value itself.
 */
export function unmaskText(text: string, mask: TextMask): string {
  let place = 0;
  let raw = '';
  for (const character of text) {
    const part = mask.parts[place];
    if (!part) break;
    if ('literal' in part && part.literal === character) {
      place++;
      continue;
    }
    let slot = place;
    while (slot < mask.parts.length && 'literal' in (mask.parts[slot] ?? {})) slot++;
    const target = mask.parts[slot];
    if (!target || !('token' in target)) break;
    if (character.search(target.token.pattern) !== -1) {
      raw += target.token.transform?.(character) ?? character;
      place = slot + 1;
    }
  }
  return raw;
}

/**
 * The raw value of a value a host gives: read as raw when it is no longer than the mask's slots and
 * each character is one its slot accepts, in order, else as formatted text (`unmaskText`). A
 * literal that a slot also accepts, as `I` in `ID-AAA`, so stays a character of a raw value.
 */
export function readMaskValue(value: string, mask: TextMask): string {
  const characters = [...value];
  if (characters.length <= mask.size) {
    const tokens = mask.parts.flatMap((part) => ('token' in part ? [part.token] : []));
    let raw = '';
    const isRaw = characters.every((character, index) => {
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
  const characters = [...readMaskValue(raw, mask)];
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
  return [...raw].length === mask.size;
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
 * The formatted text and caret after Backspace (`direction` -1) or Delete (1) at a collapsed caret
 * next to literals: the key removes the nearest slot character past them, not a literal, which
 * would only come back. `null` when the key has a character to remove itself or nothing at all.
 */
export function deleteAcrossLiterals(
  text: string,
  caret: number,
  { direction, mask }: { direction: 1 | -1; mask: TextMask },
): { raw: string; caret: number } | null {
  const isLiteralAt = (index: number) => 'literal' in (mask.parts[index] ?? { token: null });
  // The control counts UTF-16 code units, while one mask part holds one Unicode code point.
  const characters = [...text];
  const place = [...text.slice(0, caret)].length;
  let index = direction === -1 ? place - 1 : place;
  if (index < 0 || index >= characters.length || !isLiteralAt(index)) return null;
  while (index >= 0 && index < characters.length && isLiteralAt(index)) index += direction;
  if (index < 0 || index >= characters.length) return null;
  const prefix = characters.slice(0, index).join('');
  const raw = unmaskText(prefix + characters.slice(index + 1).join(''), mask);
  const before = unmaskText(prefix, mask);
  return { raw, caret: maskText(before, mask).length };
}
