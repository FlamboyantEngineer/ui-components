// The full-color file glyphs, drawn for this library from strokes with fixed colors, so they look
// the same in light and dark themes: a circuit board (a green board whose light traces bend
// between gold pads), a schematic (a cream sheet holding a transistor, its wires, junction dots
// and red pins), and their libraries, drawn as orange books.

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

// The two library glyphs are flat orange books, turned 4 degrees to the left, whose back cover
// wraps under a white page block; their covers carry an amplifier symbol or an isometric chip with
// gull-wing legs on pads.
/** The book both library glyphs draw: spine and back cover, page block, page lines and cover. */
const bookStrokes: readonly GlyphStroke[] = [
  {
    d: 'M5.37 3.19L6.37 3.12L7.4 17.84L18.62 17.05L19.22 17.01C19.71 18.28 19.99 19.46 19.88 20.72L6.66 21.65A1.5 1.5 90 0 1 5.06 20.25L3.98 4.79A1.5 1.5 90 0 1 5.37 3.19Z',
    strokeWidth: 0,
    color: '#e8a24a',
    fill: '#e8a24a',
  },
  {
    d: 'M6.65 17.89L19.22 17.01C19.64 17.98 19.75 18.83 19.56 19.74L7.34 20.6A0.5 0.5 90 0 1 6.8 20.13L6.65 17.89Z',
    strokeWidth: 0,
    color: '#f7f5f2',
    fill: '#f7f5f2',
  },
  { d: 'M7.46 18.73L18.83 17.94M7.52 19.68L19 18.88', strokeWidth: 0.35, color: '#c9c6c1' },
  {
    d: 'M6.37 3.12L18.84 2.25L19.87 16.96L7.4 17.84L6.37 3.12Z',
    strokeWidth: 0,
    color: '#f4b862',
    fill: '#f4b862',
  },
];

export const symbolLibraryStrokes: readonly GlyphStroke[] = [
  ...bookStrokes,
  { d: 'M10.72 7.38L11.12 12.96L15.71 9.84L10.72 7.38Z', strokeWidth: 1, color: '#3b2416' },
  {
    d: 'M8.63 8.93L10.82 8.77M8.82 11.72L11.02 11.57M15.71 9.84L17.5 9.71',
    strokeWidth: 1,
    color: '#3b2416',
  },
  {
    d: 'M7.39 8.41L8.59 8.33L8.67 9.53L7.47 9.61L7.39 8.41M7.58 11.21L8.78 11.12L8.86 12.32L7.67 12.4L7.58 11.21M17.46 9.11L18.66 9.03L18.74 10.23L17.55 10.31L17.46 9.11Z',
    strokeWidth: 0,
    color: '#d9473f',
    fill: '#d9473f',
  },
];

export const footprintLibraryStrokes: readonly GlyphStroke[] = [
  ...bookStrokes,
  {
    d: 'M13.48 7.88L14.47 8.36L13.15 9.25L12.16 8.77L13.48 7.88Z',
    strokeWidth: 0,
    color: '#b8691c',
    fill: '#b8691c',
  },
  {
    d: 'M8.52 11.23L9.5 11.71L8.18 12.6L7.19 12.12L8.52 11.23Z',
    strokeWidth: 0,
    color: '#b8691c',
    fill: '#b8691c',
  },
  {
    d: 'M15.71 8.96L16.69 9.45L15.37 10.34L14.39 9.85L15.71 8.96Z',
    strokeWidth: 0,
    color: '#b8691c',
    fill: '#b8691c',
  },
  {
    d: 'M10.74 12.31L11.73 12.8L10.4 13.69L9.42 13.2L10.74 12.31Z',
    strokeWidth: 0,
    color: '#b8691c',
    fill: '#b8691c',
  },
  {
    d: 'M17.93 10.05L18.92 10.53L17.59 11.42L16.61 10.94L17.93 10.05Z',
    strokeWidth: 0,
    color: '#b8691c',
    fill: '#b8691c',
  },
  {
    d: 'M12.96 13.4L13.95 13.88L12.63 14.77L11.64 14.29L12.96 13.4Z',
    strokeWidth: 0,
    color: '#b8691c',
    fill: '#b8691c',
  },
  { d: 'M12.42 8.35L12.95 7.98L13.18 8.6L13.65 8.28', strokeWidth: 0.82, color: '#b9bec5' },
  { d: 'M14.64 9.43L15.17 9.07L15.41 9.69L15.88 9.36', strokeWidth: 0.82, color: '#b9bec5' },
  { d: 'M16.87 10.52L17.4 10.16L17.63 10.77L18.11 10.45', strokeWidth: 0.82, color: '#b9bec5' },
  {
    d: 'M7.95 10.74L14.88 14.12L14.77 12.69L7.85 9.31L7.95 10.74Z',
    strokeWidth: 0,
    color: '#2c2c2c',
    fill: '#2c2c2c',
  },
  {
    d: 'M18.16 11.91L14.88 14.12L14.77 12.69L18.06 10.48L18.16 11.91Z',
    strokeWidth: 0,
    color: '#1c1c1c',
    fill: '#1c1c1c',
  },
  {
    d: 'M11.14 7.1L18.06 10.48L14.77 12.69L7.85 9.31L11.14 7.1Z',
    strokeWidth: 0,
    color: '#4b4b4b',
    fill: '#4b4b4b',
  },
  { d: 'M7.85 9.31L14.77 12.69L18.06 10.48', strokeWidth: 0.41, color: '#6a6a6a' },
  {
    d: 'M9.99 9.16A0.42 0.24 176 1 1 9.15 9.22A0.42 0.24 176 1 1 9.99 9.16Z',
    strokeWidth: 0,
    color: '#8a8a8a',
    fill: '#8a8a8a',
  },
  { d: 'M9.13 10.57L8.6 10.92L8.48 11.77L8 12.09', strokeWidth: 0.82, color: '#dfe3e8' },
  { d: 'M11.36 11.65L10.83 12.01L10.7 12.85L10.23 13.18', strokeWidth: 0.82, color: '#dfe3e8' },
  { d: 'M13.58 12.73L13.05 13.09L12.92 13.94L12.45 14.26', strokeWidth: 0.82, color: '#dfe3e8' },
];
