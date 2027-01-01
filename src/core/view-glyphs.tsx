'use client';

// The glyphs of comment actions, page and column layouts, arranging, view navigation and
// simulation setups and conversation compaction, all drawn for this library in the Heroicons outline style,
// and those of live voice: Heroicons' microphone, speaker wave, speaker x-mark and phone x-mark,
// under the notice in `glyphs.tsx`, and the microphone struck through, drawn for this library.
// Heroicons' backward, forward, play circle, rounded-square arrows and wrench and screwdriver
// follow, under the same notice; the last one's lone dot is drawn as an open circle. The turning
// arrows of a number field's steps close the file, drawn for this library.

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
export const acSourcePath =
  'M20.25 12a8.25 8.25 0 1 1-16.5 0 8.25 8.25 0 0 1 16.5 0ZM7.5 12c1.125-3 3.375-3 4.5 0s3.375 3 4.5 0';
export const SourceGlyph = /* @__PURE__ */ createGlyph('source', acSourcePath);
export const boundaryWallPath =
  'M4.5 16.5V4.5h15v12M3 16.5h18M6 16.5l-2.25 2.25M9.75 16.5 7.5 18.75M13.5 16.5l-2.25 2.25M17.25 16.5 15 18.75M21 16.5l-2.25 2.25';
export const BoundaryGlyph = /* @__PURE__ */ createGlyph('boundary', boundaryWallPath);
export const testProbePath =
  'M3.25 20.75L6.43 17.57M5.72 16.86L7.49 15.09L8.91 16.51L7.14 18.28ZM6.36 13.96L7.25 13.08L10.92 16.75L10.04 17.64ZM7.81 13.64L14 7.46L15.41 7.46L16.54 8.59L16.54 10L10.36 16.19ZM15.98 8.02C17.39 6.61 19.16 6.96 20.93 7.31';
export const ProbeGlyph = /* @__PURE__ */ createGlyph('probe', testProbePath);
export const plotPath = 'M3.75 3.75v16.5h16.5M7.5 15.75l3.75-4.5 3 2.25 5.25-6.75';
export const ResultsGlyph = /* @__PURE__ */ createGlyph('results', plotPath);
export const thermometerPath =
  'M10.5 14.25V5.25a1.5 1.5 0 0 1 3 0v9a3.75 3.75 0 1 1-3 0ZM12 15.75V9M15.75 6.75h1.5M15.75 9.75h1.5';
export const ThermalGlyph = /* @__PURE__ */ createGlyph('thermal', thermometerPath);
export const resistorPath = 'M2.25 12H6l1.5-3.75 3 7.5 3-7.5 3 7.5L18 12h3.75';
export const ElectricalGlyph = /* @__PURE__ */ createGlyph('electrical', resistorPath);
export const horseshoeMagnetPath =
  'M13.61 20.67L14.42 20.08L15.06 19.21L15.5 18.07L15.69 16.71L16.04 8.67M13.61 20.67L17.48 17.97L18.3 17.37L18.97 16.51L19.44 15.41L19.68 14.12L20.31 6.59M13.61 20.67L12.68 20.98L11.67 21L10.61 20.76L9.56 20.28L8.53 19.58L7.56 18.7L6.68 17.67L5.9 16.52L5.25 15.29L4.74 13.99L4.38 12.68L4.2 11.38L3.69 4.42M16.04 8.67L20.31 6.59M16.04 8.67L12.13 7.33M20.31 6.59L16.51 5.47L12.13 7.33M12.13 7.33L12.09 15.04L12.03 15.64L11.87 16.16L11.62 16.57L11.29 16.87L10.89 17.05L10.45 17.1L9.97 17.02L9.48 16.83L9 16.52L8.54 16.13L8.11 15.65L7.74 15.1L7.43 14.51L7.19 13.89L7.03 13.27L6.95 12.66L6.62 5.43M12.09 13.37L11.79 12.96L11.5 12.41L11.29 11.83L11.15 11.25L11.1 10.67L11.07 3.86M6.62 5.43L3.69 4.42M6.62 5.43L11.07 3.86M11.07 3.86L8.15 3L3.69 4.42M3.91 7.46L6.76 8.59L11.09 6.83M12.11 10.71L15.88 12.21L20.04 9.89';
export const ElectromagneticGlyph = /* @__PURE__ */ createGlyph(
  'electromagnetic',
  horseshoeMagnetPath,
);
export const compactionPath =
  'M12.75 3.75h4.5a2.25 2.25 0 0 1 2.25 2.25v14.25m-2.5-2.5 2.5 2.5 2.5-2.5M11.25 20.25h-4.5a2.25 2.25 0 0 1-2.25-2.25V3.75m-2.5 2.5 2.5-2.5 2.5 2.5M8.25 8.625h7.5M8.25 12h7.5M8.25 15.375h4.5';
export const CompactionGlyph = /* @__PURE__ */ createGlyph('compaction', compactionPath);
/** A branch leaving a line of commits. */
export const gitBranchPath =
  'M8.25 5.25a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0ZM8.25 18.75a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0ZM20.25 6.75a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0ZM6 7.5v9M18 9v.75a3.75 3.75 0 0 1-3.75 3.75h-4.5A3.75 3.75 0 0 0 6 17.25';
export const GitBranchGlyph = /* @__PURE__ */ createGlyph('git-branch', gitBranchPath);
/** Heroicons 2.2.0's outline tag (MIT, notice in glyphs.tsx). */
export const tagPath =
  'M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3ZM6.375 6a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z';
export const TagGlyph = /* @__PURE__ */ createGlyph('tag', tagPath);
/** Heroicons 2.2.0's outline cloud (MIT, notice in glyphs.tsx). */
export const cloudPath =
  'M2.25 15a4.5 4.5 0 0 0 4.5 4.5H18a3.75 3.75 0 0 0 1.332-7.257 3 3 0 0 0-3.758-3.848 5.25 5.25 0 0 0-10.233 2.33A4.502 4.502 0 0 0 2.25 15Z';
export const CloudGlyph = /* @__PURE__ */ createGlyph('cloud', cloudPath);
export const microphonePath =
  'M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z';
export const MicrophoneGlyph = /* @__PURE__ */ createGlyph('microphone', microphonePath);
/** Heroicons' microphone struck through, for one that hears nothing. */
export const MicrophoneMutedGlyph = /* @__PURE__ */ createGlyph(
  'microphone-muted',
  `${microphonePath}M3 3l18 18`,
);
export const speakerPath =
  'M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z';
export const SpeakerGlyph = /* @__PURE__ */ createGlyph('speaker', speakerPath);
export const speakerXMarkPath =
  'M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z';
export const SpeakerMutedGlyph = /* @__PURE__ */ createGlyph('speaker-muted', speakerXMarkPath);
export const phoneXMarkPath =
  'M15.75 3.75 18 6m0 0 2.25 2.25M18 6l2.25-2.25M18 6l-2.25 2.25m1.5 13.5c-8.284 0-15-6.716-15-15V4.5A2.25 2.25 0 0 1 4.5 2.25h1.372c.516 0 .966.351 1.091.852l1.106 4.423c.11.44-.054.902-.417 1.173l-1.293.97a1.062 1.062 0 0 0-.38 1.21 12.035 12.035 0 0 0 7.143 7.143c.441.162.928-.004 1.21-.38l.97-1.293a1.125 1.125 0 0 1 1.173-.417l4.423 1.106c.5.125.852.575.852 1.091V19.5a2.25 2.25 0 0 1-2.25 2.25h-2.25Z';
export const HangUpGlyph = /* @__PURE__ */ createGlyph('hang-up', phoneXMarkPath);
export const backwardPath =
  'M21 16.811c0 .864-.933 1.406-1.683.977l-7.108-4.061a1.125 1.125 0 0 1 0-1.954l7.108-4.061A1.125 1.125 0 0 1 21 8.689v8.122ZM11.25 16.811c0 .864-.933 1.406-1.683.977l-7.108-4.061a1.125 1.125 0 0 1 0-1.954l7.108-4.061a1.125 1.125 0 0 1 1.683.977v8.122Z';
export const BackwardGlyph = /* @__PURE__ */ createGlyph('backward', backwardPath);
export const forwardPath =
  'M3 8.689c0-.864.933-1.406 1.683-.977l7.108 4.061a1.125 1.125 0 0 1 0 1.954l-7.108 4.061A1.125 1.125 0 0 1 3 16.811V8.69ZM12.75 8.689c0-.864.933-1.406 1.683-.977l7.108 4.061a1.125 1.125 0 0 1 0 1.954l-7.108 4.061a1.125 1.125 0 0 1-1.683-.977V8.69Z';
export const ForwardGlyph = /* @__PURE__ */ createGlyph('forward', forwardPath);
export const playCirclePath =
  'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15.91 11.672a.375.375 0 0 1 0 .656l-5.603 3.113a.375.375 0 0 1-.557-.328V8.887c0-.286.307-.466.557-.327l5.603 3.112Z';
export const PlayCircleGlyph = /* @__PURE__ */ createGlyph('play-circle', playCirclePath);
export const arrowPathRoundedSquarePath =
  'M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 0 0-3.7-3.7 48.678 48.678 0 0 0-7.324 0 4.006 4.006 0 0 0-3.7 3.7c-.017.22-.032.441-.046.662M19.5 12l3-3m-3 3-3-3m-12 3c0 1.232.046 2.453.138 3.662a4.006 4.006 0 0 0 3.7 3.7 48.656 48.656 0 0 0 7.324 0 4.006 4.006 0 0 0 3.7-3.7c.017-.22.032-.441.046-.662M4.5 12l3 3m-3-3-3 3';
export const ArrowPathRoundedSquareGlyph = /* @__PURE__ */ createGlyph(
  'arrow-path-rounded-square',
  arrowPathRoundedSquarePath,
);
export const wrenchScrewdriverPath =
  'M11.42 15.17 17.25 21A2.652 2.652 0 0 0 21 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 1 1-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 0 0 4.486-6.336l-3.276 3.277a3.004 3.004 0 0 1-2.25-2.25l3.276-3.276a4.5 4.5 0 0 0-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437 1.745-1.437m6.615 8.206L15.75 15.75M5.167 19.125a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0';
export const WrenchScrewdriverGlyph = /* @__PURE__ */ createGlyph(
  'wrench-screwdriver',
  wrenchScrewdriverPath,
);
export const turnCounterclockwisePath = 'M4.5 4.5V9H9M4.9 9A7.7 7.7 0 1 1 6.6 17.4';
export const TurnCounterclockwiseGlyph = /* @__PURE__ */ createGlyph(
  'turn-counterclockwise',
  turnCounterclockwisePath,
);
export const turnClockwisePath = 'M19.5 4.5V9H15M19.1 9A7.7 7.7 0 1 0 17.4 17.4';
export const TurnClockwiseGlyph = /* @__PURE__ */ createGlyph('turn-clockwise', turnClockwisePath);
