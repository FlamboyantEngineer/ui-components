// The font and color a character grid's characters show in, as measured properties.

import { measuredProperty, type MeasuredStyle } from '../../core/hooks.js';
import type { CharacterGridProps } from './character-grid.js';

type CharacterFont = Pick<CharacterGridProps, 'fontFamily' | 'fontWeight' | 'fontStyle' | 'color'>;

/**
 * The caller's font and color for the characters, published once on the root as documented
 * properties (`--ui-character-grid-font-family` and the others) for the host stylesheet to apply
 * to the cells and the preview; only the values given.
 */
export function toFontProperties(font: CharacterFont): MeasuredStyle | undefined {
  const properties: Array<[string, string | number | undefined]> = [
    ['character-grid-font-family', font.fontFamily],
    [
      'character-grid-font-weight',
      font.fontWeight === undefined ? undefined : String(font.fontWeight),
    ],
    ['character-grid-font-style', font.fontStyle],
    ['character-grid-color', font.color],
  ];
  const style: MeasuredStyle = {};
  for (const [name, value] of properties) {
    if (value !== undefined && value !== '') Object.assign(style, measuredProperty(name, value));
  }
  return Object.keys(style).length > 0 ? style : undefined;
}
