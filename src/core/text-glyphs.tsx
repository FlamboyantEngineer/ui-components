'use client';

// The glyphs of text formatting and document structure. The first ones, to `unlink`, are Heroicons
// 2.2.0 outline icons under the notice below; the others are drawn for this library in the same
// style.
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

import { createGlyph } from './glyph-component.js';

export const bars3BottomLeftPath = 'M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12';
export const ParagraphGlyph = /* @__PURE__ */ createGlyph('paragraph', bars3BottomLeftPath);
export const boldPath =
  'M6.75 3.744h-.753v8.25h7.125a4.125 4.125 0 0 0 0-8.25H6.75Zm0 0v.38m0 16.122h6.747a4.5 4.5 0 0 0 0-9.001h-7.5v9h.753Zm0 0v-.37m0-15.751h6a3.75 3.75 0 1 1 0 7.5h-6m0-7.5v7.5m0 0v8.25m0-8.25h6.375a4.125 4.125 0 0 1 0 8.25H6.75m.747-15.38h4.875a3.375 3.375 0 0 1 0 6.75H7.497v-6.75Zm0 7.5h5.25a3.75 3.75 0 0 1 0 7.5h-5.25v-7.5Z';
export const BoldGlyph = /* @__PURE__ */ createGlyph('bold', boldPath, 'butt');
export const italicPath =
  'M5.248 20.246H9.05m0 0h3.696m-3.696 0 5.893-16.502m0 0h-3.697m3.697 0h3.803';
export const ItalicGlyph = /* @__PURE__ */ createGlyph('italic', italicPath);
export const underlinePath = 'M17.995 3.744v7.5a6 6 0 1 1-12 0v-7.5m-2.25 16.502h16.5';
export const UnderlineGlyph = /* @__PURE__ */ createGlyph('underline', underlinePath);
export const strikethroughPath =
  'M12 12a8.912 8.912 0 0 1-.318-.079c-1.585-.424-2.904-1.247-3.76-2.236-.873-1.009-1.265-2.19-.968-3.301.59-2.2 3.663-3.29 6.863-2.432A8.186 8.186 0 0 1 16.5 5.21M6.42 17.81c.857.99 2.176 1.812 3.761 2.237 3.2.858 6.274-.23 6.863-2.431.233-.868.044-1.779-.465-2.617M3.75 12h16.5';
export const StrikethroughGlyph = /* @__PURE__ */ createGlyph('strikethrough', strikethroughPath);
export const codeBracketPath =
  'M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5';
export const CodeGlyph = /* @__PURE__ */ createGlyph('code', codeBracketPath);
export const codeBracketSquarePath =
  'M14.25 9.75 16.5 12l-2.25 2.25m-4.5 0L7.5 12l2.25-2.25M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z';
export const CodeBlockGlyph = /* @__PURE__ */ createGlyph('code-block', codeBracketSquarePath);
export const h1Path =
  'M2.243 4.493v7.5m0 0v7.502m0-7.501h10.5m0-7.5v7.5m0 0v7.501m4.501-8.627 2.25-1.5v10.126m0 0h-2.25m2.25 0h2.25';
export const Heading1Glyph = /* @__PURE__ */ createGlyph('heading-1', h1Path);
export const h2Path =
  'M21.75 19.5H16.5v-1.609a2.25 2.25 0 0 1 1.244-2.012l2.89-1.445c.651-.326 1.116-.955 1.116-1.683 0-.498-.04-.987-.118-1.463-.135-.825-.835-1.422-1.668-1.489a15.202 15.202 0 0 0-3.464.12M2.243 4.492v7.5m0 0v7.502m0-7.501h10.5m0-7.5v7.5m0 0v7.501';
export const Heading2Glyph = /* @__PURE__ */ createGlyph('heading-2', h2Path);
export const h3Path =
  'M20.905 14.626a4.52 4.52 0 0 1 .738 3.603c-.154.695-.794 1.143-1.504 1.208a15.194 15.194 0 0 1-3.639-.104m4.405-4.707a4.52 4.52 0 0 0 .738-3.603c-.154-.696-.794-1.144-1.504-1.209a15.19 15.19 0 0 0-3.639.104m4.405 4.708H18M2.243 4.493v7.5m0 0v7.502m0-7.501h10.5m0-7.5v7.5m0 0v7.501';
export const Heading3Glyph = /* @__PURE__ */ createGlyph('heading-3', h3Path);
export const listBulletPath =
  'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z';
export const ListBulletGlyph = /* @__PURE__ */ createGlyph('list-bullet', listBulletPath);
export const numberedListPath =
  'M8.242 5.992h12m-12 6.003H20.24m-12 5.999h12M4.117 7.495v-3.75H2.99m1.125 3.75H2.99m1.125 0H5.24m-1.92 2.577a1.125 1.125 0 1 1 1.591 1.59l-1.83 1.83h2.16M2.99 15.745h1.125a1.125 1.125 0 0 1 0 2.25H3.74m0-.002h.375a1.125 1.125 0 0 1 0 2.25H2.99';
export const ListNumberedGlyph = /* @__PURE__ */ createGlyph('list-numbered', numberedListPath);
export const linkSlashPath =
  'M13.181 8.68a4.503 4.503 0 0 1 1.903 6.405m-9.768-2.782L3.56 14.06a4.5 4.5 0 0 0 6.364 6.365l3.129-3.129m5.614-5.615 1.757-1.757a4.5 4.5 0 0 0-6.364-6.365l-4.5 4.5c-.258.26-.479.541-.661.84m1.903 6.405a4.495 4.495 0 0 1-1.242-.88 4.483 4.483 0 0 1-1.062-1.683m6.587 2.345 5.907 5.907m-5.907-5.907L8.898 8.898M2.991 2.99 8.898 8.9';
export const UnlinkGlyph = /* @__PURE__ */ createGlyph('unlink', linkSlashPath);
export const bars3CenterMiddlePath = 'M7 6h10M4 12h16M7 18h10';
export const Bars3CenterMiddleGlyph = /* @__PURE__ */ createGlyph(
  'bars-3-center-middle',
  bars3CenterMiddlePath,
);
export const superscriptPath =
  'M4.5 8 11.5 17.5M11.5 8 4.5 17.5M14.5 5.65c.1-.95.73-1.55 1.75-1.55 1.08 0 1.85.68 1.85 1.58 0 .66-.35 1.12-1.06 1.68L14.5 9.35h3.9';
export const SuperscriptGlyph = /* @__PURE__ */ createGlyph('superscript', superscriptPath);
export const subscriptPath =
  'M4.5 6.5 11.5 16M11.5 6.5 4.5 16M14.5 16.15c.1-.95.73-1.55 1.75-1.55 1.08 0 1.85.68 1.85 1.58 0 .66-.35 1.12-1.06 1.68l-2.54 1.99h3.9';
export const SubscriptGlyph = /* @__PURE__ */ createGlyph('subscript', subscriptPath);
export const symbolPath =
  'M3.9646758 18.486744l1.1150407 1.693954h4.6831713c0 0 -4.6831713 -3.817259 -4.6831713 -8.907836 0 -4.631046 2.8282854 -7.5501934 6.8986655 -7.5413421 4.07038 0.00885 6.838637 2.7871202 6.838637 7.5413421 0 6.403598 -4.63857 8.907836 -4.63857 8.907836h4.63857l1.467249 -2.050576';
export const SpecialCharacterGlyph = /* @__PURE__ */ createGlyph('special-character', symbolPath);
export const footnotePath =
  'M3.75 12h10.5M3.75 15.75h16.5M3.75 19.5h9M17.25 5.25l1.5-1.5v6M17.25 9.75h3';
export const FootnoteGlyph = /* @__PURE__ */ createGlyph('footnote', footnotePath);
export const crossReferencePath =
  'M4.5 3.75h4.5A.75.75 0 0 1 9.75 4.5v4.5a.75.75 0 0 1-.75.75H4.5a.75.75 0 0 1-.75-.75V4.5a.75.75 0 0 1 .75-.75ZM15 14.25h4.5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-.75.75H15a.75.75 0 0 1-.75-.75V15a.75.75 0 0 1 .75-.75ZM9.75 6.75h3.75a3 3 0 0 1 3 3v2.25M14.25 9.75l2.25 2.25 2.25-2.25';
export const CrossReferenceGlyph = /* @__PURE__ */ createGlyph(
  'cross-reference',
  crossReferencePath,
);
export const abbreviationPath =
  'M3.75 15.75 7.5 6l3.75 9.75M5.06 12.375h4.88M14.25 6v9.75M14.25 12.375a3.375 3.375 0 1 0 6.75 0 3.375 3.375 0 1 0-6.75 0M4.8 19.5a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0M8.55 19.5a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0M12.3 19.5a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0M16.05 19.5a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0M19.8 19.5a.3.3 0 1 1-.6 0 .3.3 0 1 1 .6 0';
export const AbbreviationGlyph = /* @__PURE__ */ createGlyph('abbreviation', abbreviationPath);
export const pageBreakPath =
  'M6 3v5.25h12V3M6 21v-5.25h12V21M3 12h2.25M8.25 12h2.25M13.5 12h2.25M18.75 12H21';
export const PageBreakGlyph = /* @__PURE__ */ createGlyph('page-break', pageBreakPath);
export const tableOfContentsPath =
  'M3.75 6h1.5M8.25 6h12M6 12h1.5M10.5 12h9.75M6 18h1.5M10.5 18h9.75';
export const TableOfContentsGlyph = /* @__PURE__ */ createGlyph(
  'table-of-contents',
  tableOfContentsPath,
);
export const textAlignLeftPath = 'M3.75 5.25h16.5M3.75 9.75h10.5M3.75 14.25h16.5M3.75 18.75h10.5';
export const TextAlignLeftGlyph = /* @__PURE__ */ createGlyph('text-align-left', textAlignLeftPath);
export const textAlignCenterPath = 'M3.75 5.25h16.5M6.75 9.75h10.5M3.75 14.25h16.5M6.75 18.75h10.5';
export const TextAlignCenterGlyph = /* @__PURE__ */ createGlyph(
  'text-align-center',
  textAlignCenterPath,
);
export const textAlignRightPath = 'M3.75 5.25h16.5M9.75 9.75h10.5M3.75 14.25h16.5M9.75 18.75h10.5';
export const TextAlignRightGlyph = /* @__PURE__ */ createGlyph(
  'text-align-right',
  textAlignRightPath,
);
export const textAlignJustifyPath =
  'M3.75 5.25h16.5M3.75 9.75h16.5M3.75 14.25h16.5M3.75 18.75h16.5';
export const TextAlignJustifyGlyph = /* @__PURE__ */ createGlyph(
  'text-align-justify',
  textAlignJustifyPath,
);
export const fontFamilyPath =
  'M3.75 19.5 8.25 4.5l4.5 15M5.33 14.25h5.84M2.25 19.5h3M11.25 19.5h3M15.75 8.25h4.5M15.75 12h4.5M15.75 15.75h4.5';
export const FontFamilyGlyph = /* @__PURE__ */ createGlyph('font-family', fontFamilyPath);
export const fontSizePath = 'M3 5.25h10.5M8.25 5.25V19.5M14.25 11.25H21M17.625 11.25v8.25';
export const FontSizeGlyph = /* @__PURE__ */ createGlyph('font-size', fontSizePath);
// Text color and size, drawn for this library in the same style: `fontColorPath` is a capital A
// and `backgroundColorPath` a tipped paint bucket with a falling drop, both kept above a 4.5 pixel
// band at the bottom of the box, where a color button draws its swatch bar; the font size steps
// pair a capital A with an arrow pointing up or down.
export const fontColorPath = 'M6.75 16.5 12 3.75l5.25 12.75M8.6 12h6.8';
export const FontColorGlyph = /* @__PURE__ */ createGlyph('font-color', fontColorPath);
export const backgroundColorPath =
  'M6.75 2.25l4.5 4.5M10.5 4.5l6.75 6.75-6.75 6.75-6.75-6.75 6.75-6.75ZM3.75 11.25h13.5M20.25 13.5s-1.5 1.8-1.5 2.85a1.5 1.5 0 0 0 3 0c0-1.05-1.5-2.85-1.5-2.85Z';
export const BackgroundColorGlyph = /* @__PURE__ */ createGlyph(
  'background-color',
  backgroundColorPath,
);
export const increaseFontSizePath =
  'M3 19.5 8.25 6l5.25 13.5M5.04 14.25h6.42M18 15V6m0 0-3 3m3-3 3 3';
export const IncreaseFontSizeGlyph = /* @__PURE__ */ createGlyph(
  'increase-font-size',
  increaseFontSizePath,
);
export const decreaseFontSizePath =
  'M3 19.5 8.25 6l5.25 13.5M5.04 14.25h6.42M18 6v9m0 0-3-3m3 3 3-3';
export const DecreaseFontSizeGlyph = /* @__PURE__ */ createGlyph(
  'decrease-font-size',
  decreaseFontSizePath,
);
