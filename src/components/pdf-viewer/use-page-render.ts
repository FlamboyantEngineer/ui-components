'use client';

import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { useLatest } from '../../utils/use-latest.js';
import { type CanvasPixels, drawPage, type PageBitmap } from './page-bitmap.js';
import {
  createAnnotationLayer,
  createTextLayer,
  type PdfAnnotationLayer,
  type PdfLinkService,
  type PdfPage,
  type PdfTextContent,
  type PdfTextLayer,
  type PdfViewport,
} from './pdf-engine.js';
import type { LoadedPdf } from './use-pdf-document.js';

interface UsePageRenderOptions<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
> {
  loaded: LoadedPdf<V, C>;
  pageIndex: number;
  /** CSS pixels per point. */
  scale: number;
  /** Only pages near the view render; the others release their bitmap and layers. */
  isNear: boolean;
  /** A page further away that keeps its text and links, for the reader's focus or selection. */
  isKept?: boolean | undefined;
  canvas: HTMLCanvasElement | null;
  /** The canvas's size in device pixels: a new size clears the bitmap, which is drawn again. */
  pixels: CanvasPixels;
  layerRef: RefObject<HTMLDivElement | null>;
  annotationLayerRef: RefObject<HTMLDivElement | null>;
  /** Follows the links the annotation layer draws. */
  linkService: PdfLinkService;
  /** Called when the page's bitmap fails to draw; not when a drawing is cancelled. */
  onPageError?: ((pageIndex: number, error: Error) => void) | undefined;
}

/** A page's drawing: its text layer once rendered, the failure of its bitmap and a retry. */
interface PageRender {
  textLayer: PdfTextLayer | null;
  /** The bitmap's drawing failed, until the page draws again. */
  failure: Error | null;
  /** Draws the page again. */
  retry: () => void;
}

interface PageDrawing<V extends PdfViewport, C extends PdfTextContent> extends PageBitmap<V, C> {
  pageIndex: number;
}

const ignore = () => undefined;

/** Asks the engine for something; what it throws at once rejects, so an effect never throws it. */
const request = async <T>(ask: () => Promise<T>): Promise<T> => ask();

/** Builds the page's text layer in `container` and reports it once rendered; returns a cancel. */
function buildTextLayer<V extends PdfViewport, C extends PdfTextContent>(
  { loaded, pageIndex, viewport }: PageDrawing<V, C>,
  container: HTMLElement,
  onRendered: (layer: PdfTextLayer) => void,
): () => void {
  let layer: PdfTextLayer | null = null;
  let isCancelled = false;
  request(() => loaded.getTextContent(pageIndex))
    .then((content) => {
      if (isCancelled) return undefined;
      const created = createTextLayer(loaded.engine, {
        textContentSource: content,
        container,
        viewport,
      });
      layer = created;
      return created.render().then(() => {
        if (!isCancelled) onRendered(created);
      });
    })
    .catch(ignore);
  return () => {
    isCancelled = true;
    layer?.cancel();
    container.replaceChildren();
  };
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- this is the boundary reader: it checks an unchecked value and returns a typed one.
function isLink(annotation: unknown): boolean {
  return (
    typeof annotation === 'object' &&
    annotation !== null &&
    'subtype' in annotation &&
    annotation.subtype === 'Link'
  );
}

/**
 * Builds the page's links in `div` when it has any; returns a cancel. Other annotations show as the
 * bitmap draws them.
 */
function buildAnnotationLayer<V extends PdfViewport, C extends PdfTextContent>(
  { loaded, page, viewport }: PageDrawing<V, C>,
  div: HTMLDivElement,
  linkService: PdfLinkService,
): () => void {
  let layer: PdfAnnotationLayer<V, C> | null = null;
  let isCancelled = false;
  request(() => page.getAnnotations({ intent: 'display' }))
    .then((annotations) => {
      const links = annotations.filter(isLink);
      if (isCancelled || links.length === 0) return undefined;
      layer = createAnnotationLayer(loaded.engine, { div, page, viewport, linkService });
      return layer.render({
        annotations: links,
        viewport,
        div,
        page,
        linkService,
        renderForms: false,
      });
    })
    .catch(ignore);
  return () => {
    isCancelled = true;
    layer?.destroy();
    div.replaceChildren();
  };
}

/**
 * Asks the engine to release a page once it leaves the view, so scrolling through a long document
 * keeps only the pages near the view parsed and their images decoded. A page that was never near
 * holds nothing to release.
 */
export function useReleaseFarPage<V extends PdfViewport, C extends PdfTextContent>(
  page: PdfPage<V, C> | undefined,
  isNear: boolean,
): void {
  const wasNearRef = useRef(false);
  useEffect(() => {
    // Runs after the drawing's own cleanup has cancelled it; the engine waits for the cancel.
    if (!isNear && wasNearRef.current) page?.cleanup?.();
    wasNearRef.current = isNear;
  }, [isNear, page]);
}

/**
 * Draws a page's bitmap into its canvas while the page is near the view: again at every scale and
 * rotation, on a retry, and when the canvas's pixel size changes, which clears what it held (a
 * zoom of the browser, a window moved to a screen with another pixel ratio). Returns the failure
 * of the drawing until the page draws again.
 */
function usePageBitmap<V extends PdfViewport, C extends PdfTextContent>(
  { loaded, pageIndex, scale, isNear, canvas, pixels, onPageError }: UsePageRenderOptions<V, C>,
  attempt: number,
): Error | null {
  const [failure, setFailure] = useState<Error | null>(null);
  const latestOnPageError = useLatest(onPageError);
  useEffect(() => {
    const page = loaded.pages[pageIndex];
    const viewport = loaded.getViewport(pageIndex, scale);
    if (loaded.isClosed() || !isNear || !canvas || !page || !viewport) return undefined;
    const cancel = drawPage({ loaded, page, viewport }, canvas, (error) => {
      setFailure(error);
      latestOnPageError.current?.(pageIndex, error);
    });
    return () => {
      cancel();
      setFailure(null);
    };
  }, [
    attempt,
    canvas,
    isNear,
    latestOnPageError,
    loaded,
    pageIndex,
    pixels.height,
    pixels.width,
    scale,
  ]);
  return failure;
}

/**
 * Draws a page into its canvas and builds its text and annotation layers while the page is near
 * the view, again at every scale and rotation and on a retry; a kept page keeps its layers. Returns the text layer once it has
 * rendered, and the failure of the bitmap's drawing until the page draws again.
 */
export function usePageRender<V extends PdfViewport, C extends PdfTextContent>(
  options: UsePageRenderOptions<V, C>,
): PageRender {
  const { loaded, pageIndex, scale, isNear, layerRef, annotationLayerRef, linkService } = options;
  const hasLayers = isNear || options.isKept === true;
  const [textLayer, setTextLayer] = useState<PdfTextLayer | null>(null);
  const [attempt, setAttempt] = useState(0);
  const failure = usePageBitmap(options, attempt);
  useReleaseFarPage(loaded.pages[pageIndex], isNear);
  useEffect(() => {
    if (!hasLayers || loaded.isClosed()) return undefined;
    const container = layerRef.current;
    const annotationLayer = annotationLayerRef.current;
    const page = loaded.pages[pageIndex];
    const viewport = loaded.getViewport(pageIndex, scale);
    if (!container || !annotationLayer || !page || !viewport) return undefined;
    const drawing = { loaded, page, pageIndex, viewport };
    const cancels = [
      buildTextLayer(drawing, container, setTextLayer),
      loaded.hidesAnnotations ? null : buildAnnotationLayer(drawing, annotationLayer, linkService),
    ];
    return () => {
      for (const cancel of cancels) cancel?.();
      setTextLayer(null);
    };
  }, [annotationLayerRef, attempt, hasLayers, layerRef, linkService, loaded, pageIndex, scale]);
  const retry = useMemo(() => () => setAttempt((count) => count + 1), []);
  return { textLayer, failure, retry };
}
