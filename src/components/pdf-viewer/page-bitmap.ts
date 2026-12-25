// Draws page bitmaps: on the viewer's canvases and on the canvases a print lays out.

import { toError } from '../../utils/to-error-message.js';
import type { PdfPage, PdfRenderTask, PdfTextContent, PdfViewport } from './pdf-engine.js';
import type { LoadedPdf } from './use-pdf-document.js';

export interface CanvasPixels {
  width: number;
  height: number;
}

/** A page to draw and the viewport to draw it at. */
export interface PageBitmap<V extends PdfViewport, C extends PdfTextContent> {
  loaded: LoadedPdf<V, C>;
  page: PdfPage<V, C>;
  viewport: V;
}

// The engine's own default ceiling for one page bitmap.
const maxCanvasPixels = 2 ** 25;

const ignore = () => undefined;

/**
 * Starts drawing a page bitmap into `canvas`, scaled from the viewport to the canvas's device
 * pixels, with its annotations' appearances unless the document hides them.
 */
export function renderPageBitmap<V extends PdfViewport, C extends PdfTextContent>(
  { loaded, page, viewport }: PageBitmap<V, C>,
  canvas: HTMLCanvasElement,
): PdfRenderTask {
  const ratio = viewport.width > 0 ? canvas.width / viewport.width : 1;
  return page.render({
    canvas,
    viewport,
    transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
    annotationMode: loaded.hidesAnnotations
      ? loaded.engine.AnnotationMode.DISABLE
      : loaded.engine.AnnotationMode.ENABLE,
  });
}

/**
 * Draws a page bitmap into `canvas`; returns a cancel. A drawing that fails before it is cancelled
 * calls `onFailure`; the rejection that a cancel causes does not.
 */
export function drawPage<V extends PdfViewport, C extends PdfTextContent>(
  bitmap: PageBitmap<V, C>,
  canvas: HTMLCanvasElement,
  onFailure: (error: Error) => void = ignore,
): () => void {
  let task: PdfRenderTask | null = null;
  let isCancelled = false;
  // What the engine throws at once rejects as well, so no effect that draws a page ever throws.
  const draw = async () => {
    task = renderPageBitmap(bitmap, canvas);
    await task.promise;
  };
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into an Error here.
  draw().catch((error: unknown) => {
    if (!isCancelled) onFailure(toError(error));
  });
  return () => {
    isCancelled = true;
    task?.cancel();
  };
}

/**
 * A bitmap's size in pixels for a `width` by `height` area drawn at `ratio` pixels per unit, scaled
 * down so it holds at most the engine's ceiling of pixels.
 */
export function capCanvasPixels(width: number, height: number, ratio = 1): CanvasPixels {
  const area = width * height;
  const scale = area > 0 ? Math.min(ratio, Math.sqrt(maxCanvasPixels / area)) : 0;
  return { width: Math.floor(width * scale), height: Math.floor(height * scale) };
}
