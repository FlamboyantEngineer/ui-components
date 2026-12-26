'use client';

// The glyphs of comment actions, page and column layouts, arranging and view navigation, all drawn
// for this library in the Heroicons outline style.

import { createGlyph } from './glyph-component.js';
import {
  cutawayStrokes,
  orbitStrokes,
  sphereFacetedStrokes,
  sphereWireframeStrokes,
} from './glyph-strokes.js';

export const bars3BarPath =
  'M7.9411865 6.75H20.25M7.9411865 12H20.25M7.9411865 17.25H20.25M3.75 6.75v10.5';
export const Bars3BarGlyph = /* @__PURE__ */ createGlyph('bars-3-bar', bars3BarPath);
export const chatBubblePath =
  'M20.25 11.45v-4.7c0-1.55-1.07-2.9-2.58-3.15A34.7 34.7 0 0 0 12 3.15c-1.93 0-3.82.15-5.67.45-1.51.25-2.58 1.6-2.58 3.15v4.7c0 1.55 1.07 2.9 2.58 3.15.88.15 1.77.26 2.67.34v3.91l3.43-3.43c.3-.3.7-.47 1.12-.48.58-.02 1.15-.06 1.72-.12.8-.06 1.6-.13 2.4-.22 1.51-.25 2.58-1.6 2.58-3.15Z';
export const ChatBubbleGlyph = /* @__PURE__ */ createGlyph('chat-bubble', chatBubblePath);
export const chatBubbleCheckPath =
  'M20.25 11.25v-4.5c0-1.55-1.07-2.9-2.58-3.15A34.7 34.7 0 0 0 12 3.15c-1.93 0-3.82.15-5.67.45-1.51.25-2.58 1.6-2.58 3.15v4.7c0 1.55 1.07 2.9 2.58 3.15.88.15 1.77.26 2.67.34v3.91l3.43-3.43c.3-.3.7-.47 1.12-.48.58-.02 1.15-.06 1.72-.12M15.25 17.25l2.2 2.2 4.05-5.7';
export const ChatBubbleCheckGlyph = /* @__PURE__ */ createGlyph(
  'chat-bubble-check',
  chatBubbleCheckPath,
);
export const chatBubblePlusPath =
  'M20.25 11.25v-4.5c0-1.55-1.07-2.9-2.58-3.15A34.7 34.7 0 0 0 12 3.15c-1.93 0-3.82.15-5.67.45-1.51.25-2.58 1.6-2.58 3.15v4.7c0 1.55 1.07 2.9 2.58 3.15.88.15 1.77.26 2.67.34v3.91l3.43-3.43c.3-.3.7-.47 1.12-.48.58-.02 1.15-.06 1.72-.12M18.5 13.75v6M15.5 16.75h6';
export const ChatBubblePlusGlyph = /* @__PURE__ */ createGlyph(
  'chat-bubble-plus',
  chatBubblePlusPath,
);
export const chatBubbleXMarkPath =
  'M20.25 11.25v-4.5c0-1.55-1.07-2.9-2.58-3.15A34.7 34.7 0 0 0 12 3.15c-1.93 0-3.82.15-5.67.45-1.51.25-2.58 1.6-2.58 3.15v4.7c0 1.55 1.07 2.9 2.58 3.15.88.15 1.77.26 2.67.34v3.91l3.43-3.43c.3-.3.7-.47 1.12-.48.58-.02 1.15-.06 1.72-.12M15.75 14l5.5 5.5M21.25 14l-5.5 5.5';
export const ChatBubbleXMarkGlyph = /* @__PURE__ */ createGlyph(
  'chat-bubble-x-mark',
  chatBubbleXMarkPath,
);
export const cubePerspectivePath =
  'M3 6.542 11.8 3.491 21 5.836l-3.047 7.705-4.86 6.968-6.614-6.114ZM3 6.542l10.838 6.632L21 5.836m-7.162 7.338-.745 7.335';
export const CubePerspectiveGlyph = /* @__PURE__ */ createGlyph(
  'cube-perspective',
  cubePerspectivePath,
);
export const layoutAddBelowPath =
  'M4.125 12h15.75c.621 0 1.125-.504 1.125-1.125v-6c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875v6C3 11.496 3.504 12 4.125 12ZM12 3.75V12M12 15v6M9 18h6';
export const LayoutAddBelowGlyph = /* @__PURE__ */ createGlyph(
  'layout-add-below',
  layoutAddBelowPath,
);
export const layoutHalvesPath =
  'M4.125 19.5h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125ZM12 4.5v15';
export const LayoutHalvesGlyph = /* @__PURE__ */ createGlyph('layout-halves', layoutHalvesPath);
export const layoutSinglePath =
  'M4.125 19.5h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125Z';
export const LayoutSingleGlyph = /* @__PURE__ */ createGlyph('layout-single', layoutSinglePath);
export const layoutThirdTwoThirdsPath =
  'M4.125 19.5h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125ZM9 4.5v15';
export const LayoutThirdTwoThirdsGlyph = /* @__PURE__ */ createGlyph(
  'layout-third-two-thirds',
  layoutThirdTwoThirdsPath,
);
export const layoutThirdsPath =
  'M4.125 19.5h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125ZM9 4.5v15M15 4.5v15';
export const LayoutThirdsGlyph = /* @__PURE__ */ createGlyph('layout-thirds', layoutThirdsPath);
export const layoutTwoThirdsThirdPath =
  'M4.125 19.5h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125ZM15 4.5v15';
export const LayoutTwoThirdsThirdGlyph = /* @__PURE__ */ createGlyph(
  'layout-two-thirds-third',
  layoutTwoThirdsThirdPath,
);
export const libraryPath =
  'M12 6v15m0-15C9.5 3.7 5.4 3.1 2 4.5v15c3.4-1.4 7.5-.8 10 1.5m0-15c2.5-2.3 6.6-2.9 10-1.5v15c-3.4-1.4-7.5-.8-10 1.5';
export const LibraryGlyph = /* @__PURE__ */ createGlyph('library', libraryPath);
export const pageFitHeightPath =
  'M6 3h12a1.5 1.5 0 0 1 1.5 1.5v15a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 6 3ZM12 6.75v10.5M9.75 9 12 6.75 14.25 9M9.75 15 12 17.25 14.25 15';
export const FitHeightGlyph = /* @__PURE__ */ createGlyph('fit-height', pageFitHeightPath);
export const pageLandscapePath =
  'M4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6ZM6.75 9.75h10.5M6.75 12h10.5M6.75 14.25h6';
export const PageLandscapeGlyph = /* @__PURE__ */ createGlyph('page-landscape', pageLandscapePath);
export const pagePortraitPath =
  'M7.5 3h9A1.5 1.5 0 0 1 18 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3ZM9 7.5h6M9 10.5h6M9 13.5h3.75';
export const PagePortraitGlyph = /* @__PURE__ */ createGlyph('page-portrait', pagePortraitPath);
export const alignVerticalCentersPath =
  'M3.75 12h16.5M12 3.75v6m-3-3 3 3 3-3M12 20.25v-6m-3 3 3-3 3 3';
export const AlignVerticalCentersGlyph = /* @__PURE__ */ createGlyph(
  'align-vertical-centers',
  alignVerticalCentersPath,
);
export const panPath =
  'M12 3v18M3 12h18M14.121 5.121 12 3 9.879 5.121M9.879 18.879 12 21l2.121-2.121M5.121 9.879 3 12l2.121 2.121M18.879 14.121 21 12l-2.121-2.121';
export const PanGlyph = /* @__PURE__ */ createGlyph('pan', panPath);
export const zoomPerspectivePath =
  'M12 2.25 16.125 7.5h-2.25L15 15h3.75L12 21.75 5.25 15H9l1.125-7.5h-2.25Z';
export const ZoomGlyph = /* @__PURE__ */ createGlyph('zoom', zoomPerspectivePath);
export const zoomFitPath =
  'm21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607ZM7.125 8.625v-1.5h1.5M12.375 7.125h1.5v1.5M13.875 12.375v1.5h-1.5M8.625 13.875h-1.5v-1.5';
export const ZoomFitGlyph = /* @__PURE__ */ createGlyph('zoom-fit', zoomFitPath);
export const CutawayGlyph = /* @__PURE__ */ createGlyph('cutaway', cutawayStrokes);
export const SphereFacetedGlyph = /* @__PURE__ */ createGlyph(
  'sphere-faceted',
  sphereFacetedStrokes,
);
export const SphereWireframeGlyph = /* @__PURE__ */ createGlyph(
  'sphere-wireframe',
  sphereWireframeStrokes,
);
export const OrbitGlyph = /* @__PURE__ */ createGlyph('orbit', orbitStrokes);
