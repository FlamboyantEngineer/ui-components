'use client';

import {
  createContext,
  memo,
  type ReactNode,
  type RefObject,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { ListBox, ListBoxItem, type Selection } from '../../primitives/index.js';
import { shouldVirtualize } from '../../utils/automatic-virtualization.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import { ListVirtualizer } from '../../utils/list-virtualizer.js';
import { readSingleKey } from '../../utils/read-single-key.js';
import { useElementSize } from '../../utils/use-element-size.js';
import { capCanvasPixels, drawPage } from './page-bitmap.js';
import { toPageRotation } from './page-geometry.js';
import type { PdfPage, PdfTextContent, PdfViewport } from './pdf-engine.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import { useDevicePixelRatio } from './use-device-pixel-ratio.js';
import { type NearPages, useNearPages } from './use-near-pages.js';
import { useReleaseFarPage } from './use-page-render.js';
import type { LoadedPdf } from './use-pdf-document.js';

interface PdfViewerThumbnailsProps<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
> {
  /** The open document as the reader turned it. */
  view: LoadedPdf<V, C>;
  currentPage: number;
  onPageChange: (pageIndex: number) => void;
  scrollerRef: RefObject<HTMLElement | null>;
}

interface PdfThumbnailProps<V extends PdfViewport, C extends PdfTextContent> {
  view: LoadedPdf<V, C>;
  pageIndex: number;
  isNear: boolean;
  registerPage: NearPages['registerPage'];
  /** The width the other thumbnails draw at, until this one is measured. */
  width: number;
  onMeasure: (metrics: ThumbnailMetrics) => void;
}

/** What every thumbnail shares: the width of its page, and the room its option adds in height. */
interface ThumbnailMetrics {
  width: number;
  inset: number;
}

interface ThumbnailItem {
  pageIndex: number;
}

const noSize = { width: 0, height: 0 };

/** Taken for the first drawing alone: the first thumbnail drawn tells the real ones. */
const estimatedMetrics: ThumbnailMetrics = { width: 160, inset: 32 };

/** The space around and between thumbnails that a layout places, where no stylesheet reaches. */
const listPadding = 12;
const listGap = 8;

/**
 * Draws the page of an option. It reaches the options through context, so a page turn or a page
 * nearing the view leaves the collection as it is.
 */
const DrawThumbnailContext = createContext<(pageIndex: number) => ReactNode>(() => null);

function readSelectedPage(keys: Selection): number | null {
  const key = readSingleKey(keys);
  return typeof key === 'number' ? key : null;
}

/** Has the engine release a page whose thumbnail leaves the list while its page is still near. */
function useReleaseRemovedPage<V extends PdfViewport, C extends PdfTextContent>(
  page: PdfPage<V, C> | undefined,
): void {
  useEffect(() => () => void page?.cleanup?.(), [page]);
}

/**
 * One page drawn as wide as its item, and only while the item is within a sidebar's height of the
 * view. The stylesheet sizes the item; the canvas follows it.
 */
function PdfThumbnailCanvasContent<V extends PdfViewport, C extends PdfTextContent>({
  view,
  pageIndex,
  isNear,
  registerPage,
  width: sharedWidth,
  onMeasure,
}: PdfThumbnailProps<V, C>) {
  // The item mounts with the canvas, inside React Aria's collection, so both are held in state.
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const attachCanvas = useCallback(
    (element: HTMLCanvasElement | null) => {
      setCanvas(element);
      registerPage(pageIndex, element?.parentElement ?? null);
    },
    [pageIndex, registerPage],
  );
  const measuredWidth = useElementSize(canvas?.parentElement)?.width;
  const width = measuredWidth ?? sharedWidth;
  const page = view.sizes[pageIndex] ?? noSize;
  const height = page.width > 0 ? (width * page.height) / page.width : 0;
  const ratio = useDevicePixelRatio(canvas);
  const pixels = isNear ? capCanvasPixels(width, height, ratio) : noSize;
  useReleaseFarPage(view.pages[pageIndex], isNear);

  useEffect(() => {
    const pdfPage = view.pages[pageIndex];
    if (view.isClosed()) return undefined;
    if (!canvas || !pdfPage || pixels.width === 0 || page.width === 0) return undefined;
    const rotation = toPageRotation(pdfPage, view.rotation);
    const viewport = pdfPage.getViewport({ scale: width / page.width, rotation });
    return drawPage({ loaded: view, page: pdfPage, viewport }, canvas);
  }, [canvas, page.width, pageIndex, pixels.height, pixels.width, view, width]);
  useReleaseRemovedPage(view.pages[pageIndex]);

  useLayoutEffect(() => {
    const option = canvas?.parentElement;
    if (!option || measuredWidth === undefined) return;
    onMeasure({ width: measuredWidth, inset: option.offsetHeight - canvas.offsetHeight });
  }, [canvas, measuredWidth, onMeasure]);

  return (
    <canvas
      {...hooks.slot('thumbnail-canvas')}
      ref={attachCanvas}
      width={pixels.width}
      height={pixels.height}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

/** A thumbnail draws again only when its own page, nearness or document changes. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic parameters; the wrapped component keeps them
const PdfThumbnailCanvas = /* @__PURE__ */ memo(
  PdfThumbnailCanvasContent,
) as typeof PdfThumbnailCanvasContent;

function ThumbnailPage({ pageIndex }: ThumbnailItem) {
  return use(DrawThumbnailContext)(pageIndex);
}

/** Keeps the thumbnails in view where they are while the sidebar is resized. */
function useKeptScrollPlace(scrollerRef: RefObject<HTMLElement | null>, rowHeight: number | null) {
  const previous = useRef(rowHeight);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const step = previous.current === null ? 0 : previous.current + listGap;
    previous.current = rowHeight;
    if (!scroller || rowHeight === null || step === 0) return;
    scroller.scrollTop *= (rowHeight + listGap) / step;
  }, [rowHeight, scrollerRef]);
}

/**
 * Draws only the thumbnails near the view, each placed by its measured height; those not drawn yet
 * take `rowHeight`. `null` leaves every thumbnail in flow.
 */
function ThumbnailVirtualizer({
  rowHeight,
  children,
}: {
  rowHeight: number | null;
  children: ReactNode;
}) {
  if (rowHeight === null) return children;
  return (
    <ListVirtualizer
      layoutOptions={{ estimatedRowHeight: rowHeight, gap: listGap, padding: listPadding }}
      shouldObserveItemSize
    >
      {children}
    </ListVirtualizer>
  );
}

/**
 * The pages as thumbnails, the current one selected; choosing one goes to its page. Above 100
 * pages only the thumbnails near the view are in the page.
 */
export function PdfViewerThumbnails<V extends PdfViewport, C extends PdfTextContent>({
  view,
  currentPage,
  onPageChange,
  scrollerRef,
}: PdfViewerThumbnailsProps<V, C>) {
  const strings = useText(contentStrings);
  const { nearPages, registerPage } = useNearPages(scrollerRef);
  const [metrics, setMetrics] = useState(estimatedMetrics);
  const onMeasure = useCallback(
    (next: ThumbnailMetrics) =>
      setMetrics((current) => (isShallowEqual(current, next) ? current : next)),
    [],
  );
  const count = view.pages.length;
  const items = useMemo(
    () => Array.from({ length: count }, (_, pageIndex): ThumbnailItem => ({ pageIndex })),
    [count],
  );
  const first = view.sizes[0];
  const pageHeight = first && first.width > 0 ? (metrics.width * first.height) / first.width : 0;
  const rowHeight = shouldVirtualize(count, undefined) ? pageHeight + metrics.inset : null;
  useKeptScrollPlace(scrollerRef, rowHeight);
  const drawThumbnail = (pageIndex: number) => (
    <PdfThumbnailCanvas
      view={view}
      pageIndex={pageIndex}
      isNear={nearPages?.has(pageIndex) ?? false}
      registerPage={registerPage}
      width={metrics.width}
      onMeasure={onMeasure}
    />
  );
  return (
    <DrawThumbnailContext value={drawThumbnail}>
      <ThumbnailVirtualizer rowHeight={rowHeight}>
        <ListBox
          aria-label={strings.pages}
          className={hooks.slotClass('thumbnails')}
          data-virtualized={rowHeight !== null || undefined}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[currentPage]}
          onSelectionChange={(keys) => {
            const pageIndex = readSelectedPage(keys);
            if (pageIndex !== null) onPageChange(pageIndex);
          }}
          items={items}
          dependencies={[strings]}
        >
          {({ pageIndex }) => (
            <ListBoxItem
              id={pageIndex}
              textValue={strings.pageNumber(pageIndex + 1)}
              aria-label={strings.pageNumber(pageIndex + 1)}
              className={hooks.slotClass('thumbnail')}
            >
              <ThumbnailPage pageIndex={pageIndex} />
              <span {...hooks.slot('thumbnail-label')}>{pageIndex + 1}</span>
            </ListBoxItem>
          )}
        </ListBox>
      </ThumbnailVirtualizer>
    </DrawThumbnailContext>
  );
}
