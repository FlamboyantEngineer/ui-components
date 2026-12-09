import { describe, expect, it } from 'vitest';
import {
  describeFormatInputs,
  formatColor,
  storeColorText,
  toColorText,
  toStoredValue,
} from './color-values.js';

describe('color values', () => {
  it('UIC-COLOR-FIELD-3.1 writes alpha while transparency is allowed or the color is translucent', () => {
    expect(formatColor('#33669980', 'rgb', { allowsTransparency: true })).toBe(
      'rgba(51, 102, 153, 0.5)',
    );
    expect(formatColor('#33669980', 'hex', { allowsTransparency: true })).toBe('#33669980');
    expect(formatColor('#336699', 'hex', { allowsTransparency: true })).toBe('#336699FF');
    expect(formatColor('#336699', 'hsl', { allowsTransparency: true })).toBe(
      'hsla(210, 50%, 40%, 1)',
    );
    // Without transparency an opaque color has no alpha, and a translucent one keeps it.
    expect(formatColor('#336699', 'hex')).toBe('#336699');
    expect(formatColor('#33669980', 'hex')).toBe('#33669980');
    expect(formatColor('#33669980', 'rgb')).toBe('rgba(51, 102, 153, 0.5)');
    expect(formatColor('not a color', 'hex')).toBe('not a color');
  });

  it('UIC-COLOR-FIELD-3.1 keeps every hex alpha byte exact', () => {
    for (let byte = 0; byte < 256; byte += 1) {
      const text = `#123456${byte.toString(16).padStart(2, '0')}`;
      expect(
        storeColorText(formatColor(text, 'hex', { allowsTransparency: true }), 'hex', true),
      ).toBe(text);
    }
    expect(formatColor('#1234567f', 'rgb', { allowsTransparency: true })).toBe(
      'rgba(18, 52, 86, 0.5)',
    );
  });

  it('UIC-COLOR-FIELD-3.2 lists the inputs of each format', () => {
    expect(describeFormatInputs('hex')).toEqual({ hasHex: true, space: undefined, channels: [] });
    expect(describeFormatInputs('hex', true).channels).toEqual(['alpha']);
    expect(describeFormatInputs('rgb')).toEqual({
      hasHex: false,
      space: 'rgb',
      channels: ['red', 'green', 'blue'],
    });
    expect(describeFormatInputs('hsl', true).channels).toEqual([
      'hue',
      'saturation',
      'lightness',
      'alpha',
    ]);
    expect(describeFormatInputs('hsb').channels).toEqual(['hue', 'saturation', 'brightness']);
  });

  it('UIC-COLOR-FIELD-3.4 UIC-COLOR-FIELD-4.3 stores hex in lower case and other formats as written', () => {
    const typed = 'rgba(51, 102, 153, 0.5)';
    expect(storeColorText(typed, 'hex')).toBe('#33669980');
    expect(storeColorText(typed, 'rgb')).toBe('rgba(51, 102, 153, 0.5)');
    expect(storeColorText('rgb(51, 102, 153)', 'hex', true)).toBe('#336699ff');
    expect(storeColorText('rgb(51, 102, 153)', 'rgb')).toBe('rgb(51, 102, 153)');
    expect(storeColorText('rgb(51, 102, 153)', 'hsl')).toBe('hsl(210, 50%, 40%)');
    expect(storeColorText('336699', 'hex')).toBe('#336699');
    expect(storeColorText('hsl(210, 50%, 40%)', 'hex')).toBe('#336699');
    expect(storeColorText('not a color', 'hex')).toBeNull();
    // Hex has no digits for a fraction: the channels round to whole numbers.
    expect(storeColorText('rgb(10.5, 20, 30)', 'hex')).toBe('#0b141e');
    expect(formatColor('rgb(10.4, 20.6, 30)', 'hex')).toBe('#0A151E');
    expect(toStoredValue({ toString: () => '#AABBCC', getChannelValue: () => 1 }, 'hex')).toBe(
      '#aabbcc',
    );
    expect(toColorText(' 336699 ')).toBe('#336699');
    expect(toColorText('rgb(51, 102, 153)')).toBe('rgb(51, 102, 153)');
    expect(toColorText('not a color')).toBeNull();
    expect(toColorText('  ')).toBeNull();
    expect(toColorText(null)).toBeNull();
  });
});

describe('color text forms', () => {
  it('UIC-COLOR-FIELD-3.2 reads color names, functions in any case and their space syntax', () => {
    expect(storeColorText('red', 'hex')).toBe('#ff0000');
    expect(storeColorText('RebeccaPurple', 'hex')).toBe('#663399');
    expect(storeColorText('rgb(1, 2, 3)', 'hex')).toBe('#010203');
    expect(storeColorText('RGB(1,2,3)', 'hex')).toBe('#010203');
    expect(storeColorText('rgb(1 2 3)', 'hex')).toBe('#010203');
    expect(storeColorText('rgb(1 2 3 / 50%)', 'hex', true)).toBe('#01020380');
    expect(storeColorText('hsl(120deg 50% 50%)', 'hex')).toBe('#40bf40');
    expect(storeColorText('hsl(120, 50%, 50%)', 'hex')).toBe('#40bf40');
    expect(storeColorText('#abc', 'hex')).toBe('#aabbcc');
    expect(storeColorText('abc', 'hex')).toBe('#aabbcc');
  });

  it('UIC-COLOR-FIELD-4.3 reads a bare fraction, percent RGB and HSL without percent signs', () => {
    expect(storeColorText('hsl(120 50% 50% / .5)', 'hex', true)).toBe('#40bf4080');
    expect(storeColorText('hsl(120, 50%, 50%, .5)', 'hex', true)).toBe('#40bf4080');
    expect(storeColorText('rgb(1 2 3 / .5)', 'hex', true)).toBe('#01020380');
    expect(storeColorText('rgb(100% 0% 0%)', 'hex')).toBe('#ff0000');
    expect(storeColorText('hsl(120 50 50)', 'hex')).toBe('#40bf40');
  });

  it('UIC-COLOR-FIELD-4.3 keeps a stored HSL text the same when it is stored again', () => {
    const stored = storeColorText('hsla(296.68, 92.89%, 50.39%, 0.5)', 'hsl', true);
    expect(stored).toBe('hsla(296.68, 92.89%, 50.39%, 0.5)');
    expect(storeColorText(stored ?? '', 'hsl', true)).toBe(stored);
    expect(storeColorText('#a1b2c3', 'hsb')).toBe('hsb(210, 17.44%, 76.47%)');
  });

  it('UIC-COLOR-FIELD-3.2 refuses text that is no color rather than filtering it into one', () => {
    for (const text of ['rgb(1, 2)', 'rgb(1 2 3 / 4 / 5)', 'transparent', 'reddish', 'b123x']) {
      expect(storeColorText(text, 'hex')).toBeNull();
    }
  });
});
