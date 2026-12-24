'use client';

// The glyphs of file types: Heroicons 2.2.0 outline icons under the notice below, that document
// holding a mark, and badges drawn for this library in the same style, each a rounded badge holding
// the type's emblem. The circuit board, schematic and their libraries are drawn in color
// (`file-glyph-strokes.ts`).
//
// MIT License
//
// Copyright (c) Tailwind Labs, Inc.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

import {
  circuitBoardStrokes,
  footprintLibraryStrokes,
  schematicStrokes,
  symbolLibraryStrokes,
} from './file-glyph-strokes.js';
import { createGlyph } from './glyph-component.js';
import { documentPath } from './glyphs.js';

/** PDF is Heroicons' document holding the letters PDF. */
export const documentPdfPath = `${documentPath}M6.25 18.5v-6h1.1a1.5 1.5 0 0 1 0 3H6.25M11.05 12.5h.25a2.25 3 0 0 1 0 6h-.25ZM15.75 18.5v-6h2M15.75 15.25h1.6`;
export const FilePdfGlyph = /* @__PURE__ */ createGlyph('file-pdf', documentPdfPath);
export const archiveBoxPath =
  'm20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z';
export const ArchiveBoxGlyph = /* @__PURE__ */ createGlyph('archive-box', archiveBoxPath);
export const filmPath =
  'M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 0 1-1.125-1.125M3.375 19.5h1.5C5.496 19.5 6 18.996 6 18.375m-3.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-1.5A1.125 1.125 0 0 1 18 18.375M20.625 4.5H3.375m17.25 0c.621 0 1.125.504 1.125 1.125M20.625 4.5h-1.5C18.504 4.5 18 5.004 18 5.625m3.75 0v1.5c0 .621-.504 1.125-1.125 1.125M3.375 4.5c-.621 0-1.125.504-1.125 1.125M3.375 4.5h1.5C5.496 4.5 6 5.004 6 5.625m-3.75 0v1.5c0 .621.504 1.125 1.125 1.125m0 0h1.5m-1.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m1.5-3.75C5.496 8.25 6 7.746 6 7.125v-1.5M4.875 8.25C5.496 8.25 6 8.754 6 9.375v1.5m0-5.25v5.25m0-5.25C6 5.004 6.504 4.5 7.125 4.5h9.75c.621 0 1.125.504 1.125 1.125m1.125 2.625h1.5m-1.5 0A1.125 1.125 0 0 1 18 7.125v-1.5m1.125 2.625c-.621 0-1.125.504-1.125 1.125v1.5m2.625-2.625c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125M18 5.625v5.25M7.125 12h9.75m-9.75 0A1.125 1.125 0 0 1 6 10.875M7.125 12C6.504 12 6 12.504 6 13.125m0-2.25C6 11.496 5.496 12 4.875 12M18 10.875c0 .621-.504 1.125-1.125 1.125M18 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m-12 5.25v-5.25m0 5.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125m-12 0v-1.5c0-.621-.504-1.125-1.125-1.125M18 18.375v-5.25m0 5.25v-1.5c0-.621.504-1.125 1.125-1.125M18 13.125v1.5c0 .621.504 1.125 1.125 1.125M18 13.125c0-.621.504-1.125 1.125-1.125M6 13.125v1.5c0 .621-.504 1.125-1.125 1.125M6 13.125C6 12.504 5.496 12 4.875 12m-1.5 0h1.5m-1.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M19.125 12h1.5m0 0c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h1.5m14.25 0h1.5';
export const FilmGlyph = /* @__PURE__ */ createGlyph('film', filmPath);
const badge =
  'M3.75 4h16.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H3.75a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 3.75 4Z';
export const fileBadgeImagePath = `${badge}M5.25 16.75 10 11.25l3 3.5 2-2 3.75 4M17 8.75a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z`;
export const FileImageGlyph = /* @__PURE__ */ createGlyph('file-image', fileBadgeImagePath);
export const speakerWavePath =
  'M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z';
export const FileAudioGlyph = /* @__PURE__ */ createGlyph('file-audio', speakerWavePath);
export const documentTextPath =
  'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z';
export const FileDocumentGlyph = /* @__PURE__ */ createGlyph('file-document', documentTextPath);
/** Data files are the document holding a code mark, a slash between two angle brackets. */
export const documentDataPath = `${documentPath}M9.75 12.75 7.5 15.5l2.25 2.75M14.25 12.75l2.25 2.75-2.25 2.75M12.75 12.25l-1.5 6.5`;
export const FileDataGlyph = /* @__PURE__ */ createGlyph('file-data', documentDataPath);
export const fileBadgeSpreadsheetPath = `${badge}M6.7 7.55h10.6v8.9H6.7ZM6.7 12h10.6M10.25 7.55v8.9M13.8 7.55v8.9`;
export const FileSpreadsheetGlyph = /* @__PURE__ */ createGlyph(
  'file-spreadsheet',
  fileBadgeSpreadsheetPath,
);
export const fileBadgeMarkdownPath = `${badge}M6 15.5v-7l2.75 3.5 2.75-3.5v7M16 8.5v7M13.75 13.25 16 15.5l2.25-2.25`;
export const FileMarkdownGlyph = /* @__PURE__ */ createGlyph(
  'file-markdown',
  fileBadgeMarkdownPath,
);
export const FileSchematicGlyph = /* @__PURE__ */ createGlyph('file-schematic', schematicStrokes);
export const FileCircuitBoardGlyph = /* @__PURE__ */ createGlyph(
  'file-circuit-board',
  circuitBoardStrokes,
);
export const FileSymbolLibraryGlyph = /* @__PURE__ */ createGlyph(
  'file-symbol-library',
  symbolLibraryStrokes,
);
export const FileFootprintLibraryGlyph = /* @__PURE__ */ createGlyph(
  'file-footprint-library',
  footprintLibraryStrokes,
);
/** Gerber files are the document holding their stack of plotted layers. */
export const documentGerberPath = `${documentPath}M12 11l3.75 1.85L12 14.7l-3.75-1.85ZM8.25 15l3.75 1.85L15.75 15M8.25 17.25l3.75 1.85 3.75-1.85`;
export const FileGerberGlyph = /* @__PURE__ */ createGlyph('file-gerber', documentGerberPath);
/** A 3D model is the document holding an isometric cube. */
export const document3dModelPath = `${documentPath}M12 11.75l3.25 1.85v3.75L12 19.2l-3.25-1.85V13.6ZM8.75 13.6 12 15.45l3.25-1.85M12 15.45v3.75`;
export const File3dModelGlyph = /* @__PURE__ */ createGlyph('file-3d-model', document3dModelPath);
