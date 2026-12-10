// The full-color file glyphs, drawn for this library from strokes with fixed colors, so they look
// the same in light and dark themes: a circuit board (a green board whose light traces bend
// between gold pads) and a schematic (a cream sheet holding a transistor, its wires, junction dots
// and red pins).

import type { GlyphStroke } from './glyph-types.js';

/** The rounded square both full-color file glyphs draw as their board or sheet. */
const tile =
  'M6 3.75h12a2.25 2.25 0 0 1 2.25 2.25v12a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18V6A2.25 2.25 0 0 1 6 3.75Z';
const wire = '#3a3a3a';

export const circuitBoardStrokes: readonly GlyphStroke[] = [
  { d: tile, color: '#1b5e20', fill: '#2e7d32' },
  { d: 'M7.25 13.5v-1l3.5-3.5h4.5M9.75 20.25V16l3.5-3.5h7M16.75 7.5V3.75', color: '#81c784' },
  {
    d: 'M8.75 15a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M18.25 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
    color: '#c98a12',
    fill: '#f5c04a',
  },
];

export const schematicStrokes: readonly GlyphStroke[] = [
  { d: tile, color: '#b9ad95', fill: '#ece3d0' },
  {
    d: 'M5.5 12H11M14.5 8.25V5.5M11 10.75l3.5-2.5M11 13.25l3.5 2.5M14.5 15.75V18M7 12v6h11.5M14.5 6.5h4',
    strokeWidth: 1.25,
    color: wire,
  },
  { d: 'M11 9.5v5', strokeWidth: 1.75, color: wire },
  { d: 'M14.5 15.75 12.54 15.39 13.52 14.01Z', strokeWidth: 0.6, color: wire, fill: wire },
  {
    d: 'M7.6 12a.6.6 0 1 1-1.2 0 .6.6 0 1 1 1.2 0M15.1 18a.6.6 0 1 1-1.2 0 .6.6 0 1 1 1.2 0M15.1 6.5a.6.6 0 1 1-1.2 0 .6.6 0 1 1 1.2 0',
    strokeWidth: 0.8,
    color: wire,
    fill: wire,
  },
  {
    d: 'M3.75 11.25h1.75v1.5H3.75ZM13.75 3.75h1.5V5.5h-1.5ZM18.5 5.75h1.75v1.5H18.5ZM18.5 17.25h1.75v1.5H18.5Z',
    strokeWidth: 0.75,
    color: '#9e1f2d',
    fill: '#c62839',
  },
];
