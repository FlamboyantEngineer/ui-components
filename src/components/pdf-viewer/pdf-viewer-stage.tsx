'use client';

import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useMemo,
  useState,
} from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { ContextMenu, type ContextMenuProps } from '../context-menu/context-menu.js';
import { InlineError } from '../inline-error/inline-error.js';
import { LoadingOverlay } from '../loading-overlay/loading-overlay.js';
import type { PdfPageGeometry } from './page-geometry.js';
import type { PdfAttachment } from './pdf-attachments.js';
import type { PdfTextContent, PdfViewport } from './pdf-engine.js';
import type { PdfMatchRange } from './pdf-search.js';
import type { PdfViewerAttachmentListProps } from './pdf-viewer-attachments.js';
import { PdfViewerFrame } from './pdf-viewer-frame.js';
import { PdfViewerPage } from './pdf-viewer-page.js';
import { PdfViewerPassword } from './pdf-viewer-password.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import { useDevicePixelRatio } from './use-device-pixel-ratio.js';
import type { LoadedPdf, PdfDocumentResult } from './use-pdf-document.js';
import type { PdfLinks } from './use-pdf-links.js';
import type { PdfPagesController } from './use-pdf-pages.js';
import type { PdfSearchState } from './use-pdf-search.js';

interface PdfViewerStageProps<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
> {
  label: string;
  pdf: Omit<PdfDocumentResult<V, C>, 'loaded'>;
  /** The open document as the reader turned it. */
  view: LoadedPdf<V, C> | null;
  scale: number;
  pages: PdfPagesController;
  search: Pick<PdfSearchState, 'getPageRanges' | 'revealKey'>;
  scrollerRef: RefObject<HTMLDivElement | null>;
  pagesRef: RefObject<HTMLDivElement | null>;
  menu: {
    controller: ContextMenuProps['controller'];
    onContextMenu: (event: MouseEvent<HTMLElement>) => void;
  };
  /** Reports a primary click on a page. */
  onPageClick: (event: MouseEvent<HTMLElement>) => void;
  links: Pick<PdfLinks, 'linkService' | 'followDestination' | 'goToPage'>;
  isSidebarOpen: boolean;
  /** A nested file shows in place of the stage: it stays mounted, hidden, with the reader's place. */
  isHidden: boolean;
  /** The files the document carries, for the sidebar. */
  attachments: PdfViewerAttachmentListProps;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onScrollerKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  renderOverlay?: ((page: PdfPageGeometry<V>) => ReactNode) | undefined;
  onPageError?: ((pageIndex: number, error: Error) => void) | undefined;
}

const noRanges: readonly PdfMatchRange[] = [];
const noPins: readonly PdfAttachment[] = [];

/** The files pinned to each page, the same lists while the files stay the same. */
function usePinsByPage(
  attachments: readonly PdfAttachment[],
): ReadonlyMap<number, PdfAttachment[]> {
  return useMemo(() => {
    const byPage = new Map<number, PdfAttachment[]>();
    for (const attachment of attachments) {
      if (attachment.pageIndex === null || !attachment.rect) continue;
      const list = byPage.get(attachment.pageIndex) ?? [];
      list.push(attachment);
      byPage.set(attachment.pageIndex, list);
    }
    return byPage;
  }, [attachments]);
}

/** What covers the stage until the document opens: the loading overlay, the error or the password. */
function PdfViewerStageCover({
  pdf,
  scrollerRef,
}: Pick<PdfViewerStageProps, 'pdf' | 'scrollerRef'>) {
  const strings = useText(contentStrings);
  // The error leaves as its Retry loads the document again; focus waits on the document.
  const errorRef = useFocusHandover<HTMLDivElement>(() => scrollerRef.current);
  const { status, password, retry } = pdf;
  if (status === 'loading') return <LoadingOverlay />;
  if (status === 'error')
    return (
      <InlineError ref={errorRef} onRetry={retry}>
        {strings.documentFailed}
      </InlineError>
    );
  return password ? <PdfViewerPassword request={password} /> : null;
}

/** The document's pages. Every prop of a page that a change does not reach stays the same. */
function PdfViewerPages<V extends PdfViewport, C extends PdfTextContent>({
  view,
  scale,
  pixelRatio,
  pages,
  search,
  links,
  renderOverlay,
  onPageError,
  attachments,
}: Pick<
  PdfViewerStageProps<V, C>,
  'scale' | 'pages' | 'search' | 'links' | 'renderOverlay' | 'onPageError' | 'attachments'
> & { view: LoadedPdf<V, C>; pixelRatio: number }) {
  const { nearPages, keptPages, registerPage, revealElement } = pages;
  const pinsByPage = usePinsByPage(attachments.attachments);
  return view.pages.map((_, pageIndex) => {
    const isNear = nearPages?.has(pageIndex) ?? true;
    const isKept = keptPages.has(pageIndex);
    const ranges = isNear || isKept ? search.getPageRanges(pageIndex) : noRanges;
    const hasCurrent = ranges.some((range) => range.isCurrent);
    return (
      <PdfViewerPage
        key={pageIndex}
        loaded={view}
        pageIndex={pageIndex}
        scale={scale}
        pixelRatio={pixelRatio}
        isNear={isNear}
        isKept={isKept}
        ranges={ranges}
        revealKey={hasCurrent ? search.revealKey : 0}
        registerPage={registerPage}
        revealElement={revealElement}
        linkService={links.linkService}
        renderOverlay={renderOverlay}
        onPageError={onPageError}
        pins={pinsByPage.get(pageIndex) ?? noPins}
        onOpenAttachment={attachments.onOpen}
      />
    );
  });
}

/**
 * The scrolling page column, with the sidebar beside it while open, covered by the loading overlay
 * or replaced by the error or the password prompt.
 */
export function PdfViewerStage<V extends PdfViewport, C extends PdfTextContent>({
  label,
  pdf,
  view,
  scale,
  pages,
  search,
  scrollerRef,
  pagesRef,
  menu,
  onPageClick,
  links,
  isSidebarOpen,
  isHidden,
  attachments,
  onKeyDown,
  onScrollerKeyDown,
  renderOverlay,
  onPageError,
}: PdfViewerStageProps<V, C>) {
  // The page column's window sets the pixel ratio every page draws at, read once for all pages.
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  const columnRef = useMergedRefs(pagesRef, setColumn);
  const pixelRatio = useDevicePixelRatio(column);
  return (
    <PdfViewerFrame
      isHidden={isHidden}
      onKeyDown={onKeyDown}
      sidebar={
        isSidebarOpen && view
          ? {
              view,
              currentPage: pages.currentPage,
              onPageChange: links.goToPage,
              followDestination: links.followDestination,
              attachments,
            }
          : undefined
      }
    >
      <div
        {...hooks.slot('scroller')}
        ref={scrollerRef}
        // A PDF page is laid out left to right whatever the interface language, and the scroll
        // arithmetic (zoom anchors, destinations) counts scrollLeft from the left.
        dir="ltr"
        role="document"
        aria-label={label}
        // Only the document is busy: the loading overlay's status sits beside it, not inside.
        aria-busy={pdf.status === 'loading' || undefined}
        tabIndex={0}
        onScroll={pages.handleScroll}
        onKeyDown={onScrollerKeyDown}
        onContextMenu={menu.onContextMenu}
        onClick={onPageClick}
      >
        <div {...hooks.slot('pages')} ref={columnRef} style={{ position: 'relative' }}>
          {view ? (
            <PdfViewerPages
              view={view}
              scale={scale}
              pixelRatio={pixelRatio}
              pages={pages}
              search={search}
              links={links}
              renderOverlay={renderOverlay}
              onPageError={onPageError}
              attachments={attachments}
            />
          ) : null}
        </div>
        {/* Inside the scroller, so scrolling the document closes a menu left at the pointer. */}
        <ContextMenu controller={menu.controller} />
      </div>
      <PdfViewerStageCover pdf={pdf} scrollerRef={scrollerRef} />
    </PdfViewerFrame>
  );
}
