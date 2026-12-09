// A color field's value model: the stored text, the formats it is written and edited in, and the
// channels each format's inputs edit.

import { parseColor } from '../../primitives/index.js';
import { cssColorNames } from './css-color-names.js';

/** How a color is written and edited: hex, RGB, HSL or HSB; alpha follows transparency. */
export type ColorFieldFormat = 'hex' | 'rgb' | 'hsl' | 'hsb';

/** A format as React Aria writes it, with alpha (`hexa`, `rgba`) or without. */
type ColorNotation = ColorFieldFormat | 'hexa' | 'rgba' | 'hsla' | 'hsba';

/** The color space a format's channel inputs edit. */
export type ColorFormatSpace = 'rgb' | 'hsl' | 'hsb';

/** A channel a color input edits. */
export type ColorFormatChannel =
  'red' | 'green' | 'blue' | 'hue' | 'saturation' | 'lightness' | 'brightness' | 'alpha';

/** The inputs a format edits with: a hex input or the channels of a color space, then alpha. */
interface ColorFormatInputs {
  hasHex: boolean;
  space: ColorFormatSpace | undefined;
  channels: ColorFormatChannel[];
}

/** A color that writes itself in a format and reads its alpha, such as the one the picker reports. */
interface FormattableColor {
  toString(format: ColorNotation): string;
  getChannelValue(channel: 'alpha'): number;
}

const spaces: Record<ColorFieldFormat, ColorFormatSpace | undefined> = {
  hex: undefined,
  rgb: 'rgb',
  hsl: 'hsl',
  hsb: 'hsb',
};

/**
 * The notation a color is written in: the format with alpha while transparency is allowed or the
 * color is translucent, so an alpha the field cannot edit is kept rather than dropped.
 */
function toNotation(
  color: Pick<FormattableColor, 'getChannelValue'>,
  format: ColorFieldFormat,
  allowsTransparency: boolean,
): ColorNotation {
  return allowsTransparency || color.getChannelValue('alpha') < 1 ? `${format}a` : format;
}

function attemptParse(text: string) {
  try {
    return parseColor(text);
  } catch {
    return null;
  }
}

/**
 * A color in hex from its RGB channels rounded to whole numbers: hex has no digits
 * for a fraction, so `rgb(10.5, 20, 30)` writes `#0B141E`.
 */
function toHexText(color: FormattableColor, notation: ColorNotation): string {
  let rgb = parseColor(color.toString('rgba'));
  for (const channel of ['red', 'green', 'blue'] as const) {
    rgb = rgb.withChannelValue(channel, Math.round(rgb.getChannelValue(channel)));
  }
  return rgb.toString(notation);
}

const colorFunction = /^(rgb|hsl|hsb)a?\((.*)\)$/;

/**
 * A channel or alpha as React Aria reads it: a bare fraction with its leading zero (`.5` as
 * `0.5`), an angle's `deg` dropped, an alpha percent a fraction, an RGB percent a 0 to 255 value,
 * and an HSL or HSB percent channel given as a plain number with its `%`.
 */
function toChannelText(text: string, place: { space: string; index: number }): string {
  const value = text.replace(/^([+-]?)\./, '$10.');
  const percent = value.endsWith('%') ? Number(value.slice(0, -1)) : null;
  if (place.index === 3) return percent === null ? value : String(percent / 100);
  if (place.space === 'rgb') return percent === null ? value : String((percent * 255) / 100);
  if (place.index === 0) return value.replace(/deg$/, '');
  return percent === null && /^[+-]?[\d.]+$/.test(value) ? `${value}%` : value;
}

/**
 * A color text in a form React Aria reads: a CSS color name as hex (`red` as `#ff0000`), and a
 * color function in any case, written with spaces and an alpha after a slash
 * (`rgb(1 2 3 / 50%)`, `hsl(120deg 50% 50%)`), with commas and an alpha fraction.
 */
function toReadableColor(text: string): string {
  const lower = text.toLowerCase();
  const named = cssColorNames.get(lower);
  if (named) return `#${named}`;
  const call = colorFunction.exec(lower.replaceAll(/\s+/g, ' '));
  if (!call) return text;
  const [, space = '', inner = ''] = call;
  const [channels = '', alpha, ...extra] = inner.split('/').map((part) => part.trim());
  const values = channels.includes(',')
    ? channels.split(',').map((value) => value.trim())
    : channels.split(' ');
  if (extra.length > 0 || (alpha !== undefined && values.length !== 3)) return text;
  const all = alpha === undefined ? values : [...values, alpha];
  const written = all.map((value, index) => toChannelText(value, { space, index }));
  return `${space}${written.length === 4 ? 'a' : ''}(${written.join(', ')})`;
}

/**
 * A color text as the CSS color it spells, trimmed and with a `#` added to bare hex digits;
 * `null` when it is no color. A color name and the space-separated form of a color function read
 * as well (`toReadableColor`).
 */
export function toColorText(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  const readable = toReadableColor(text);
  return [readable, `#${text}`].find((candidate) => attemptParse(candidate) !== null) ?? null;
}

/**
 * A color text written in a format, with its alpha while transparency is allowed or the color is
 * translucent: a decimal alpha to two decimals, so a hex alpha (`80`) reads `0.5` rather than
 * `0.5019607843137255`. Hex keeps its exact alpha byte, as its digits are edited as they are. Text
 * that is no color is kept. A separate opacity readout can carry rounding, leaving this text exact.
 */
export function formatColor(
  text: string,
  format: ColorFieldFormat,
  {
    allowsTransparency = false,
    preserveAlpha = false,
  }: { allowsTransparency?: boolean; preserveAlpha?: boolean } = {},
): string {
  const color = attemptParse(text);
  if (!color) return text;
  const notation = toNotation(color, format, allowsTransparency);
  if (format === 'hex') return toHexText(color, notation);
  if (preserveAlpha) return color.toString(notation);
  const alpha = color.getChannelValue('alpha');
  return color.withChannelValue('alpha', Math.round(alpha * 100) / 100).toString(notation);
}

/**
 * The stored text of a color, with alpha as `formatColor` writes it: hex in lower case
 * (`#rrggbb`, `#rrggbbaa`), other formats as written.
 */
export function toStoredValue(
  color: FormattableColor,
  format: ColorFieldFormat,
  allowsTransparency = false,
): string {
  const notation = toNotation(color, format, allowsTransparency);
  if (format === 'hex') return toHexText(color, notation).toLowerCase();
  return toRoundedChannels(color, notation).toString(notation);
}

/**
 * A color in an HSL or HSB notation with its hue, saturation and lightness or brightness rounded to
 * two decimals, so a conversion's float noise (`296.68000000000006`) never reaches the stored text
 * and a stored text stays the same when stored again. RGB channels are kept as they are.
 */
function toRoundedChannels(color: FormattableColor, notation: ColorNotation): FormattableColor {
  if (!/^hs[lb]/.test(notation)) return color;
  const converted = parseColor(color.toString(notation));
  return converted
    .getColorChannels()
    .reduce(
      (rounded, channel) =>
        rounded.withChannelValue(
          channel,
          Math.round(converted.getChannelValue(channel) * 100) / 100,
        ),
      converted,
    );
}

/** A typed color text as the stored text, or `null` when it is no color. */
export function storeColorText(
  value: string,
  format: ColorFieldFormat,
  allowsTransparency = false,
): string | null {
  const text = toColorText(value);
  const color = text === null ? null : attemptParse(text);
  return color ? toStoredValue(color, format, allowsTransparency) : null;
}

/** The inputs that edit a format: the hex input or the space's three channels, then alpha. */
export function describeFormatInputs(
  format: ColorFieldFormat,
  showsAlpha = false,
): ColorFormatInputs {
  const space = spaces[format];
  const channels = space ? [...parseColor('#000000').toFormat(space).getColorChannels()] : [];
  return {
    hasHex: !space,
    space,
    channels: showsAlpha ? [...channels, 'alpha'] : channels,
  };
}

/** Whether a color text is translucent: its alpha is below one. */
export function isTranslucent(text: string | null): boolean {
  const color = text === null ? null : attemptParse(text);
  return color !== null && color.getChannelValue('alpha') < 1;
}

/**
 * A picked color with the alpha of the color text it replaces, for a picker that does not edit
 * transparency: its hex input, swatches and eye dropper never change the alpha. Without a previous
 * color the picked one is kept.
 */
export function keepAlpha<T extends { withChannelValue(channel: 'alpha', value: number): T }>(
  picked: T,
  previous: string | null,
): T {
  const color = previous === null ? null : attemptParse(previous);
  return color ? picked.withChannelValue('alpha', color.getChannelValue('alpha')) : picked;
}
