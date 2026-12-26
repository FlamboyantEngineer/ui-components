// Glyphs drawn from several strokes of their own width and dash pattern: the table border glyphs,
// a dotted grid of thin strokes with the chosen edges solid, the orbit glyph's dashed axis, the
// cutaway's thin hatching and the spheres' thin, faded edges. Drawn for this library in the
// Heroicons outline style.

import type { GlyphStroke } from './glyph-types.js';

/** The dotted grid every border glyph draws: the frame and the cross through its middle. */
const dottedGrid: readonly GlyphStroke[] = [
  { d: 'M2.25 4.5h19.5v15H2.25Z', strokeWidth: 1, dashArray: '0.5 1.8', dashOffset: 2 },
  { d: 'M2.25 12h19.5', strokeWidth: 1, dashArray: '0.5 2', dashOffset: 0.5 },
  { d: 'M12 4.5v15', strokeWidth: 1, dashArray: '0.5 2', dashOffset: 0.2 },
];

export const borderNoneStrokes: readonly GlyphStroke[] = dottedGrid;
export const borderBottomStrokes: readonly GlyphStroke[] = [
  ...dottedGrid,
  { d: 'M2.25 19.5h19.5' },
];
export const borderLeftStrokes: readonly GlyphStroke[] = [...dottedGrid, { d: 'M2.25 4.5v15' }];
export const borderRightStrokes: readonly GlyphStroke[] = [...dottedGrid, { d: 'M21.75 4.5v15' }];
export const borderTopStrokes: readonly GlyphStroke[] = [...dottedGrid, { d: 'M2.25 4.5h19.5' }];
export const borderOutsideStrokes: readonly GlyphStroke[] = [
  ...dottedGrid,
  { d: 'M2.25 19.5h19.5M2.25 4.5h19.5M2.25 4.5v15M21.75 4.5v15' },
];

/**
 * A sphere with an orbit ring tilted toward the viewer: the ring crosses in front of the sphere,
 * whose outline breaks under it, hides behind it at the back and ends in an arrowhead. The dashed
 * axis shows above and below the sphere; each run starts and ends on a dash.
 */
export const orbitStrokes: readonly GlyphStroke[] = [
  {
    d: 'M16.137 15.232a5.25 5.25 0 0 1-8.274 0M6.774 12.503a5.25 5.25 0 1 1 10.452 0M2.838 10.224A9.75 3 0 1 0 19.469 9.322M21.828 8.228l-2.359 1.094 1.093 2.359',
  },
  { d: 'M12 2.25V6', dashArray: '0.75 2.25' },
  { d: 'M12 18v3.75', dashArray: '0.75 2.25' },
];

/**
 * A C-shaped block in isometric view, cut through both arms: the two cut ends facing the viewer
 * are hatched with thin diagonal lines, as a section is in a drawing.
 */
export const cutawayStrokes: readonly GlyphStroke[] = [
  {
    d: 'M6.36 6.06 11.67 3l5.97 3.45-5.31 3.06ZM6.36 6.06v11.49L12.33 21l5.31-3.06v-3.83l-5.31 3.06V21M12.33 9.51v3.83l5.31-3.06V6.45M12.33 13.34 9.68 11.81v3.83l2.65 1.53M9.68 15.64l5.3-3.07 2.66 1.54M14.98 12.57v-.76',
  },
  {
    d: 'M15.87 18.96 17.64 16.66M12.33 21l5.31-6.89M12.33 18.45l1.77-2.3M15.87 11.3 17.64 9M12.33 13.34l5.31-6.89M12.33 10.79l1.77-2.3',
    strokeWidth: 1,
  },
];

/** A six-by-four sphere mesh tilted toward the viewer: its outline, front edges and hidden rear edges. */
const sphereOutline =
  'M12 3.62L7.48 4.38L5.82 6.69L3.27 12.88L5.82 18.55L10.35 20.24L12 20.38L16.52 19.62L18.18 17.31L20.73 11.12L18.18 5.45L13.65 3.76Z';
const sphereFrontEdges =
  'M20.73 11.12L18.39 14.39L16.52 7.77L12 3.62L18.18 5.45L16.52 7.77L10.35 8.39L12 3.62L5.82 6.69L10.35 8.39L9.66 15.27L18.39 14.39L16.52 19.62L10.35 20.24L9.66 15.27L3.27 12.88';
const sphereRearEdges =
  'M3.27 12.88L5.61 9.61L7.48 4.38L13.65 3.76L14.34 8.73L5.61 9.61L7.48 16.23L5.82 18.55L12 20.38L18.18 17.31L13.65 15.61L14.34 8.73L20.73 11.12M7.48 16.23L13.65 15.61L12 20.38Z';

export const sphereFacetedStrokes: readonly GlyphStroke[] = [
  { d: sphereOutline, strokeWidth: 0.5 },
  { d: sphereFrontEdges, strokeWidth: 0.5, opacity: 0.25 },
];

export const sphereWireframeStrokes: readonly GlyphStroke[] = [
  { d: sphereOutline, strokeWidth: 0.5 },
  { d: sphereFrontEdges, strokeWidth: 0.5 },
  { d: sphereRearEdges, strokeWidth: 0.5, opacity: 0.35 },
];
