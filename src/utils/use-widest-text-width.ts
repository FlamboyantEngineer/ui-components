'use client';

import { type RefObject, useEffect, useState } from 'react';
import { isOneOf } from './is-one-of.js';
import { listenFontsLoaded } from './listen-fonts-loaded.js';
import { useStableArray } from './use-stable-array.js';

type TextContext = OffscreenCanvasRenderingContext2D;

/** CSS `font-stretch` percentages and the keywords a canvas takes for them. */
const stretchKeywords: ReadonlyArray<readonly [number, CanvasFontStretch]> = [
  [50, 'ultra-condensed'],
  [62.5, 'extra-condensed'],
  [75, 'condensed'],
  [87.5, 'semi-condensed'],
  [100, 'normal'],
  [112.5, 'semi-expanded'],
  [125, 'expanded'],
  [150, 'extra-expanded'],
  [200, 'ultra-expanded'],
];

/** The `font-variant-caps` values a canvas takes besides `normal`. */
const variantCaps: readonly CanvasFontVariantCaps[] = [
  'small-caps',
  'all-small-caps',
  'petite-caps',
  'all-petite-caps',
  'unicase',
  'titling-caps',
];

/** The canvas keyword nearest to a computed `font-stretch`, which browsers give as a percentage. */
function toStretchKeyword(stretch: string): CanvasFontStretch {
  const percent = Number.parseFloat(stretch);
  if (!Number.isFinite(percent)) {
    const keyword = stretchKeywords.find(([, name]) => name === stretch);
    return keyword ? keyword[1] : 'normal';
  }
  let nearest: readonly [number, CanvasFontStretch] = [100, 'normal'];
  for (const entry of stretchKeywords) {
    if (Math.abs(entry[0] - percent) < Math.abs(nearest[0] - percent)) nearest = entry;
  }
  return nearest[1];
}

/** Copies the computed text styles that change a text's width onto the canvas it supports. */
function applyTextStyle(canvas: TextContext, style: CSSStyleDeclaration) {
  canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if ('letterSpacing' in canvas) canvas.letterSpacing = style.letterSpacing || 'normal';
  if ('wordSpacing' in canvas) canvas.wordSpacing = style.wordSpacing || 'normal';
  if ('fontStretch' in canvas) canvas.fontStretch = toStretchKeyword(style.fontStretch);
  if ('fontKerning' in canvas) canvas.fontKerning = toKerning(style.fontKerning);
  if ('fontVariantCaps' in canvas) canvas.fontVariantCaps = toVariantCaps(style.fontVariantCaps);
}

function toKerning(kerning: string): CanvasFontKerning {
  return kerning === 'normal' || kerning === 'none' ? kerning : 'auto';
}

function toVariantCaps(caps: string): CanvasFontVariantCaps {
  return isOneOf(variantCaps, caps) ? caps : 'normal';
}

/** The text as `text-transform` draws it: upper case, lower case or each word capitalized. */
function transformText(text: string, transform: string): string {
  if (transform === 'uppercase') return text.toLocaleUpperCase();
  if (transform === 'lowercase') return text.toLocaleLowerCase();
  if (transform === 'capitalize') {
    return text.replaceAll(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) =>
      space.concat(letter.toLocaleUpperCase()),
    );
  }
  return text;
}

/**
 * The canvas every measurement shares, made again only when the platform's canvas changes, with
 * the widths it measured by font and text.
 */
let shared: {
  owner: typeof OffscreenCanvas;
  canvas: TextContext | null;
  widths: Map<string, Map<string, number>>;
} | null = null;
/** The documents whose font loads clear the widths. */
const watchedFonts = new WeakSet<FontFaceSet>();
/** Past this many fonts the widths start over, so they cannot grow without bound. */
const fontLimit = 64;

function sharedMeasurer() {
  if (typeof OffscreenCanvas === 'undefined') return null;
  if (shared?.owner !== OffscreenCanvas) {
    const canvas = new OffscreenCanvas(1, 1).getContext('2d');
    shared = { owner: OffscreenCanvas, canvas, widths: new Map() };
  }
  return shared.canvas ? { canvas: shared.canvas, widths: shared.widths } : null;
}

/**
 * The widths measured in a font, kept while the document's fonts are loaded; `null` while fonts
 * load, when a text's width may still change. A font that finishes loading clears them all.
 */
function widthsIn(
  widths: Map<string, Map<string, number>>,
  font: string,
  fonts: FontFaceSet | undefined,
): Map<string, number> | null {
  if (fonts) {
    if (!watchedFonts.has(fonts)) {
      watchedFonts.add(fonts);
      fonts.addEventListener('loadingdone', () => widths.clear());
    }
    if (fonts.status !== 'loaded') return null;
  }
  let inFont = widths.get(font);
  if (!inFont) {
    if (widths.size >= fontLimit) widths.clear();
    inFont = new Map();
    widths.set(font, inFont);
  }
  return inFont;
}

/** Everything in a computed style that changes how wide a text is drawn. */
function fontSignature(style: CSSStyleDeclaration): string {
  return [
    style.fontStyle,
    style.fontWeight,
    style.fontSize,
    style.fontFamily,
    style.letterSpacing,
    style.wordSpacing,
    style.fontStretch,
    style.fontKerning,
    style.fontVariantCaps,
    style.textTransform,
  ].join('|');
}

function widestText(element: Element, texts: readonly string[]): number | null {
  const measurer = sharedMeasurer();
  const view = element.ownerDocument.defaultView;
  if (!measurer || !view) return null;
  const { canvas } = measurer;
  const style = view.getComputedStyle(element);
  const font = fontSignature(style);
  const known = widthsIn(measurer.widths, font, element.ownerDocument.fonts);
  let isStyled = false;
  let widest = 0;
  for (const text of texts) {
    let width = known?.get(text);
    if (width === undefined) {
      if (!isStyled) applyTextStyle(canvas, style);
      isStyled = true;
      width = canvas.measureText(transformText(text, style.textTransform)).width;
      known?.set(text, width);
    }
    widest = Math.max(widest, width);
  }
  return Math.ceil(widest);
}

/**
 * The width, in pixels, of the widest of `texts` in the font of `ref`'s element, measured on a
 * canvas once per set of texts, again when `fontKey` changes (a value that changes when the
 * element's font may have, such as a choice a stylesheet draws in its own font), again when the
 * document's fonts are ready if they were still loading, and again whenever fonts finish loading
 * in the element's document later on. `null` where no canvas is available.
 */
export function useWidestTextWidth(
  ref: RefObject<Element | null>,
  texts: readonly string[],
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- any value serves as the identity whose change resets the state.
  fontKey?: unknown,
): number | null {
  const [width, setWidth] = useState<number | null>(null);
  const lines = useStableArray(texts);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    let active = true;
    const measure = () => {
      if (active) setWidth(widestText(element, lines));
    };
    measure();
    const fonts = element.ownerDocument.fonts as FontFaceSet | undefined;
    if (fonts && fonts.status !== 'loaded') void fonts.ready.then(measure);
    // A font that loads later, through a stylesheet or a FontFace added after mount, measures again.
    const stopListening = listenFontsLoaded(element, measure);
    return () => {
      active = false;
      stopListening();
    };
    // `fontKey` only marks when to measure again; the font itself is read from the element.
  }, [ref, lines, fontKey]);
  return width;
}
