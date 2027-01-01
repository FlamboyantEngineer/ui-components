'use client';

import { memo, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { Button } from '../button/button.js';
import { InlineError } from '../inline-error/inline-error.js';
import { highlightTextRuns } from './highlights.js';
import { capCanvasPixels } from './page-bitmap.js';
import type { PdfPageGeometry } from './page-geometry.js';
import type { PdfAttachment } from './pdf-attachments.js';
import { toDisplayedPoint } from './pdf-destination.js';
import type { PdfLinkService, PdfTextContent, PdfTextLayer, PdfViewport } from './pdf-engine.js';
import type { PdfMatchRange } from './pdf-search.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import { usePageRender } from './use-page-render.js';
import type { LoadedPdf } from './use-pdf-document.js';
import type { PdfPagesController } from './use-pdf-pages.js';

const noSize = { width: 0, height: 0 };

interface PdfViewerPageProps<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
> {
  loaded: LoadedPdf<V, C>;
  pageIndex: number;
  /** CSS pixels per point. */
  scale: number;
  /** Device pixels per CSS pixel in the page's window. */
  pixelRatio: number;
  isNear: boolean;
  /** A page further away that keeps its text, links and overlay for the focus or the selection. */
  isKept: boolean;
  ranges: readonly PdfMatchRange[];
  /** Changes to bring the current match into view; only the page that holds it is given one. */
  revealKey: number;
  registerPage: PdfPagesController['registerPage'];
  revealElement: PdfPagesController['revealElement'];
  /** Follows the page's links. */
  linkService: PdfLinkService;
  /** The caller's content over the page. */
  renderOverlay?: ((page: PdfPageGeometry<V>) => ReactNode) | undefined;
  /** Called when the page's bitmap fails to draw. */
  onPageError?: ((pageIndex: number, error: Error) => void) | undefined;
  /** The files pinned to the page. */
  pins: readonly PdfAttachment[];
  /** Opens a file pinned to the page. */
  onOpenAttachment: (attachment: PdfAttachment) => void;
}

interface UseMatchHighlightsOptions {
  textLayer: PdfTextLayer | null;
  ranges: readonly PdfMatchRange[];
  revealKey: number;
  revealElement: (element: HTMLElement) => void;
}

/** Marks the page's matches in its text layer and brings a newly current match into view. */
function useMatchHighlights({
  textLayer,
  ranges,
  revealKey,
  revealElement,
}: UseMatchHighlightsOptions) {
  const revealed = useRef(-1);
  useEffect(() => {
    if (!textLayer || ranges.length === 0) return undefined;
    const highlighted = highlightTextRuns({
      runs: textLayer.textDivs,
      texts: textLayer.textContentItemsStr,
      ranges,
    });
    if (highlighted.current && revealed.current !== revealKey) {
      revealed.current = revealKey;
      revealElement(highlighted.current);
    }
    return highlighted.restore;
  }, [ranges, revealElement, revealKey, textLayer]);
}

/**
 * A page's size in CSS pixels at the zoom, and its canvas's size in device pixels while it is near
 * the view.
 */
function readPageSize<V extends PdfViewport, C extends PdfTextContent>({
  loaded,
  pageIndex,
  scale,
  pixelRatio,
  isNear,
}: Pick<PdfViewerPageProps<V, C>, 'loaded' | 'pageIndex' | 'scale' | 'pixelRatio' | 'isNear'>) {
  const size = loaded.sizes[pageIndex] ?? noSize;
  const width = size.width * scale;
  const height = size.height * scale;
  return { width, height, pixels: isNear ? capCanvasPixels(width, height, pixelRatio) : noSize };
}

/**
 * One page: its bitmap with the selectable text layer and the links over it, sized to the zoom.
 */
/** A page that failed to draw, in the page's direction although the scroller is left to right. */
function PageError({
  pageIndex,
  isShown,
  onRetry,
}: {
  pageIndex: number;
  isShown: boolean;
  onRetry: () => void;
}) {
  const strings = useText(contentStrings);
  const { direction } = useLocale();
  // The error leaves as the page draws again; focus waits on the document's scroller.
  const errorRef = useFocusHandover<HTMLDivElement>(
    (parent) => parent?.closest<HTMLElement>(`.${hooks.slotClass('scroller')}`) ?? null,
  );
  if (!isShown) return null;
  return (
    <div
      {...hooks.slot('page-error')}
      ref={errorRef}
      dir={direction}
      style={{ position: 'absolute', inset: 0 }}
    >
      <InlineError onRetry={onRetry}>{strings.pageFailed(pageIndex + 1)}</InlineError>
    </div>
  );
}

/** The caller's content over a page, in the page's own direction. */
function PageOverlay({ children }: { children: ReactNode }) {
  // The scroller is left to right; the caller's overlay keeps the page's direction.
  const { direction } = useLocale();
  return (
    // Transparent to the pointer, so text under the caller's content can still be selected.
    <div
      {...hooks.slot('overlay')}
      dir={direction}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
    >
      {children}
    </div>
  );
}

/**
 * Buttons over the files pinned to the page, at their spots as displayed, which open them. The
 * page's bitmap draws each pin; the button names and opens it.
 */
function AttachmentPins<V extends PdfViewport, C extends PdfTextContent>({
  loaded,
  pageIndex,
  scale,
  pins,
  onOpenAttachment,
}: Pick<PdfViewerPageProps<V, C>, 'loaded' | 'pageIndex' | 'scale' | 'pins' | 'onOpenAttachment'>) {
  const strings = useText(contentStrings);
  const page = loaded.pages[pageIndex];
  if (!page || pins.length === 0) return null;
  return (
    <div
      {...hooks.slot('attachment-pins')}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
    >
      {pins.map((pin) => {
        const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = pin.rect ?? [];
        const a = toDisplayedPoint(page, loaded.rotation, { x: x1, y: y1 });
        const b = toDisplayedPoint(page, loaded.rotation, { x: x2, y: y2 });
        return (
          // The spot is functional geometry; the button inside fills it.
          <span
            key={pin.id}
            {...hooks.slot('attachment-pin')}
            style={{
              position: 'absolute',
              left: Math.min(a.left, b.left) * scale,
              top: Math.min(a.top, b.top) * scale,
              width: Math.abs(a.left - b.left) * scale,
              height: Math.abs(a.top - b.top) * scale,
              pointerEvents: 'auto',
            }}
          >
            <Button
              variant="ghost"
              aria-label={strings.openAttachment(fileNameText(pin.name))}
              onPress={() => onOpenAttachment(pin)}
            />
          </span>
        );
      })}
    </div>
  );
}

function PdfViewerPageContent<V extends PdfViewport, C extends PdfTextContent>({
  loaded,
  pageIndex,
  scale,
  pixelRatio,
  isNear,
  isKept,
  ranges,
  revealKey,
  registerPage,
  revealElement,
  linkService,
  renderOverlay,
  onPageError,
  pins,
  onOpenAttachment,
}: PdfViewerPageProps<V, C>) {
  // The render draws into the canvas once it is mounted, so the canvas is held in state.
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const annotationLayerRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useCallback(
    (element: HTMLDivElement | null) => registerPage(pageIndex, element),
    [pageIndex, registerPage],
  );
  const { width, height, pixels } = readPageSize({ loaded, pageIndex, scale, pixelRatio, isNear });
  const { textLayer, failure, retry } = usePageRender({
    loaded,
    pageIndex,
    scale,
    isNear,
    isKept,
    canvas,
    pixels,
    layerRef,
    annotationLayerRef,
    linkService,
    onPageError,
  });
  useMatchHighlights({ textLayer, ranges, revealKey, revealElement });
  const viewport = isNear || isKept ? loaded.getViewport(pageIndex, scale) : undefined;
  return (
    <div
      {...hooks.slot('page')}
      ref={pageRef}
      data-error={failure ? true : undefined}
      style={{ position: 'relative', width, height }}
    >
      <canvas
        {...hooks.slot('canvas')}
        ref={setCanvas}
        width={pixels.width}
        height={pixels.height}
        style={{ position: 'absolute', left: 0, top: 0, width, height }}
        aria-hidden="true"
      />
      <div
        {...hooks.slot('text-layer')}
        ref={layerRef}
        style={{ position: 'absolute', inset: 0 }}
      />
      {/* Transparent to the pointer between its links, so the text under it stays selectable. */}
      <div
        {...hooks.slot('annotation-layer')}
        ref={annotationLayerRef}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      />
      {renderOverlay && viewport ? (
        <PageOverlay>{renderOverlay({ pageIndex, viewport })}</PageOverlay>
      ) : null}
      {viewport ? (
        <AttachmentPins {...{ loaded, pageIndex, scale, pins, onOpenAttachment }} />
      ) : null}
      <PageError pageIndex={pageIndex} isShown={failure !== null} onRetry={retry} />
    </div>
  );
}

/** A page renders again only when one of its own props changes, not for each change of the viewer. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic parameters; the wrapped component keeps them
export const PdfViewerPage = /* @__PURE__ */ memo(
  PdfViewerPageContent,
) as typeof PdfViewerPageContent;
