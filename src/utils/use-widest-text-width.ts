'use client';

import { type RefObject, useEffect, useState } from 'react';
import { isOneOf } from './is-one-of.js';
import { listenFontsLoaded } from './listen-fonts-loaded.js';
import { createLruCache } from './lru-cache.js';
import { observeSizes } from './observe-changes.js';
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
  if (transform === 'uppercase') return text.toUpperCase();
  if (transform === 'lowercase') return text.toLowerCase();
  if (transform === 'capitalize') {
    return text.replaceAll(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) =>
      space.concat(letter.toUpperCase()),
    );
  }
  return text;
}

type TextWidths = ReturnType<typeof createLruCache<string, number>>;

interface TextMeasurer {
  owner: typeof OffscreenCanvas;
  canvas: TextContext | null;
  widths: TextWidths;
}

// A font name can resolve to different faces in different documents.
const measurers = new WeakMap<Document, TextMeasurer>();
const watchedFonts = new WeakSet<FontFaceSet>();
const widthLimit = 4096;

function getMeasurer(document: Document, view: Window & typeof globalThis): TextMeasurer | null {
  const Canvas = view.OffscreenCanvas;
  if (typeof Canvas !== 'function') return null;
  let measurer = measurers.get(document);
  if (measurer?.owner !== Canvas) {
    measurer = {
      owner: Canvas,
      canvas: new Canvas(1, 1).getContext('2d'),
      widths: createLruCache(widthLimit),
    };
    measurers.set(document, measurer);
  }
  return measurer;
}

/**
 * The document's widths stay cached only while its fonts are loaded. A font that finishes loading
 * can replace the face used for any measured text.
 */
function getWidths(document: Document, measurer: TextMeasurer): TextWidths | null {
  const fonts = document.fonts as FontFaceSet | undefined;
  if (fonts && !watchedFonts.has(fonts)) {
    watchedFonts.add(fonts);
    fonts.addEventListener('loadingdone', () => {
      const current = measurers.get(document);
      if (current) current.widths = createLruCache(widthLimit);
    });
  }
  return !fonts || fonts.status === 'loaded' ? measurer.widths : null;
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

/** The width of each of `texts` in the font of `element`, or `null` where no canvas can measure. */
function measureTexts(element: Element, texts: readonly string[]): number[] | null {
  const document = element.ownerDocument;
  const view = document.defaultView;
  if (!view) return null;
  const measurer = getMeasurer(document, view);
  if (!measurer?.canvas) return null;
  const { canvas } = measurer;
  const style = view.getComputedStyle(element);
  const font = fontSignature(style);
  const prefix = `${String(font.length)}:${font}`;
  const known = getWidths(document, measurer);
  let isStyled = false;
  return texts.map((text) => {
    const key = prefix + text;
    let width = known?.get(key);
    if (width === undefined) {
      if (!isStyled) applyTextStyle(canvas, style);
      isStyled = true;
      width = canvas.measureText(transformText(text, style.textTransform)).width;
      known?.set(key, width);
    }
    return width;
  });
}

function widestText(element: Element, texts: readonly string[]): number | null {
  const widths = measureTexts(element, texts);
  return widths ? Math.ceil(Math.max(0, ...widths)) : null;
}

function textWidths(element: Element, texts: readonly string[]) {
  const widths = measureTexts(element, texts);
  return widths ? new Map(texts.map((text, index) => [text, widths[index] ?? 0])) : null;
}

/**
 * The width, in pixels, of the widest of `texts` in the font of `ref`'s element, measured on a
 * canvas once per set of texts, again when `fontKey` changes (a value that changes when the
 * element's font may have, such as a choice a stylesheet draws in its own font), again when the
 * element changes size with another font (a new `size`, a larger root font), again when the
 * document's fonts are ready if they were still loading, and again whenever fonts finish loading
 * in the element's document later on. `null` where no canvas is available.
 */
export function useWidestTextWidth(
  ref: RefObject<Element | null>,
  texts: readonly string[],
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- any value serves as the identity whose change resets the state.
  fontKey?: unknown,
): number | null {
  return useTextMeasure(ref, texts, { fontKey, read: widestText });
}

/**
 * The width, in pixels, of each of `texts` in the font of `ref`'s element, measured as
 * `useWidestTextWidth` measures, by text. `null` where no canvas is available.
 */
export function useTextWidths(
  ref: RefObject<Element | null>,
  texts: readonly string[],
): ReadonlyMap<string, number> | null {
  return useTextMeasure(ref, texts, { fontKey: undefined, read: textWidths });
}

function useTextMeasure<T>(
  ref: RefObject<Element | null>,
  texts: readonly string[],
  {
    fontKey,
    read,
  }: { fontKey: unknown; read: (element: Element, texts: readonly string[]) => T | null },
): T | null {
  const [width, setWidth] = useState<T | null>(null);
  const lines = useStableArray(texts);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    let active = true;
    let font = '';
    const readFont = () => {
      const view = element.ownerDocument.defaultView;
      return view ? fontSignature(view.getComputedStyle(element)) : '';
    };
    const measure = () => {
      if (!active) return;
      font = readFont();
      setWidth(read(element, lines));
    };
    measure();
    const fonts = element.ownerDocument.fonts as FontFaceSet | undefined;
    if (fonts && fonts.status !== 'loaded') void fonts.ready.then(measure);
    // A font that loads later, through a stylesheet or a FontFace added after mount, measures again.
    const stopListening = listenFontsLoaded(element, measure);
    // A new font size changes the element's box; a box that only grew with its text keeps the width.
    const stopObserving = observeSizes([element], () => {
      if (readFont() !== font) measure();
    });
    return () => {
      active = false;
      stopObserving();
      stopListening();
    };
    // `fontKey` only marks when to measure again; the font itself is read from the element.
  }, [ref, lines, fontKey, read]);
  return width;
}
