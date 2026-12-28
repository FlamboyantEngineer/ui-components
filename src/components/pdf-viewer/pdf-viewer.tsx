'use client';

import type { ReactNode } from 'react';
import { measuredProperty } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import type { MenuEntry } from '../menu/menu.js';
import { ProjectionContent } from '../projection/projection.js';
import type { PdfPageGeometry, PdfPagePoint, PdfPageRect, PdfSelection } from './page-geometry.js';
import type { PdfAttachment } from './pdf-attachments.js';
import type {
  PdfDocumentOptions,
  PdfEngine,
  PdfSource,
  PdfTextContent,
  PdfViewport,
} from './pdf-engine.js';
import type { PdfSearchOptions } from './pdf-search.js';
import { type PdfAttachmentFile, PdfViewerAttachmentView } from './pdf-viewer-attachment-view.js';
import { PdfViewerStage } from './pdf-viewer-stage.js';
import { PdfViewerToolbar } from './pdf-viewer-toolbar.js';
import type { PdfZoom } from './pdf-zoom.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import type { PdfDocumentAccess } from './use-pdf-access.js';
import type { PdfCommandName } from './use-pdf-commands.js';
import type { PdfMenuIcons } from './use-pdf-context-menu.js';
import type { PdfSearchControls } from './use-pdf-search.js';
import { usePdfViewer } from './use-pdf-viewer.js';
import type { PdfVisiblePosition } from './use-pdf-visible-position.js';

export type {
  PdfPageGeometry,
  PdfPagePoint,
  PdfPageRect,
  PdfPoint,
  PdfRect,
  PdfSelection,
} from './page-geometry.js';
export { findBoxAtPoint } from './page-geometry.js';
export type { PdfAttachment, PdfAttachmentKind } from './pdf-attachments.js';
export type { PdfSearchOptions } from './pdf-search.js';
export type { PdfAttachmentFile } from './pdf-viewer-attachment-view.js';
export type { PdfDocumentAccess, PdfPageContent } from './use-pdf-access.js';
export type { PdfCommandName } from './use-pdf-commands.js';
export type { PdfMenuAction, PdfMenuIcons } from './use-pdf-context-menu.js';
export type { PdfSearchControls, PdfSearchResult } from './use-pdf-search.js';
export type { PdfVisiblePosition } from './use-pdf-visible-position.js';

export interface PdfViewerProps<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
>
  extends RefProps<HTMLDivElement>, BaseProps {
  /**
   * The document's URL or bytes; `null` while the bytes are on their way. A new array is a new
   * document; a URL, as text or a `URL` object, is the same document while its address is.
   */
  source: PdfSource | null;
  /** Loads the PDF engine when a document starts loading, for example `() => import('pdfjs-dist')`. */
  loadEngine: () => Promise<PdfEngine<V, C>>;
  /** URL of the engine's worker script, set on the engine before it opens a document. */
  workerSrc?: string | undefined;
  /** Options the engine opens a document with: request headers, credentials, character maps, fonts. */
  documentOptions?: PdfDocumentOptions | undefined;
  /** Names the document; the toolbar is named after it. Defaults to the provider's `document` string. */
  'aria-label'?: string | undefined;
  /** The zoom, a percentage or a fit mode (controlled). */
  zoom?: PdfZoom | undefined;
  /** The zoom the viewer opens at (uncontrolled). Defaults to `page-width`. */
  defaultZoom?: PdfZoom | undefined;
  /** Positive, strictly increasing zoom percentages; invalid ladders use 25–1000% in 25% steps. */
  zoomLevels?: readonly number[] | undefined;
  /**
   * Called with the requested zoom and the percent it applies whenever either changes: a request,
   * or a fit mode following the viewer's size.
   */
  onZoomChange?: ((zoom: PdfZoom, percent: number) => void) | undefined;
  /** Controls placed at the end of the toolbar, after the viewer's own. */
  actions?: ReactNode;
  /** Controls placed at the start of the toolbar, before the viewer's own. */
  leadingActions?: ReactNode;
  /** Draws the toolbar at the `ProjectionOutlet` of this slot instead of above the pages. */
  toolbarSlot?: string | undefined;
  /** Opens the sidebar of page thumbnails and outline. */
  defaultSidebarOpen?: boolean | undefined;
  /** Draws the pages' annotations and links. Defaults to true; `false` leaves both out. */
  showAnnotations?: boolean | undefined;
  /** Called when the engine or the document cannot be opened. */
  onError?: ((error: Error) => void) | undefined;
  /**
   * Called when a page's bitmap fails to draw, with the page's zero-based index. The page shows the
   * failure with a retry; a drawing cancelled by scrolling, zoom or another document is not one.
   */
  onPageError?: ((pageIndex: number, error: Error) => void) | undefined;
  /**
   * Called when printing or saving the document fails. A print cancelled by a newer one, another
   * document or the viewer's unmount is not a failure.
   */
  onCommandError?: ((command: PdfCommandName, error: Error) => void) | undefined;
  /** The page the reader is on, zero-based: the viewer goes to it when it changes. */
  page?: number | undefined;
  /** The page a document opens at when `page` is not set, zero-based. */
  defaultPage?: number | undefined;
  /** Called with the page the reader is on, zero-based, whenever it changes. */
  onPageChange?: ((pageIndex: number) => void) | undefined;
  /** A destination the document defines by name, gone to each time it changes. */
  destination?: string | null | undefined;
  /** A rectangle on a page, in points, brought into view each time it changes. */
  revealRect?: PdfPageRect | null | undefined;
  /** Draws content over each page that renders, positioned with the page's viewport. */
  renderPageOverlay?: ((page: PdfPageGeometry<V>) => ReactNode) | undefined;
  /** Called with the viewports of the pages that render whenever that set or the zoom changes. */
  onPageViewports?: ((viewports: ReadonlyMap<number, V>) => void) | undefined;
  /** The find query; the caller owns it when set. */
  searchQuery?: string | undefined;
  /** Called with the query typed into the find controls. */
  onSearchQueryChange?: ((query: string) => void) | undefined;
  /** How the find matches the query; the caller owns the options when set. */
  searchOptions?: PdfSearchOptions | undefined;
  /** Called with the find options chosen in the find controls. */
  onSearchOptionsChange?: ((options: PdfSearchOptions) => void) | undefined;
  /** The current match, zero-based and taken modulo the number of matches; the caller owns it when set. */
  matchIndex?: number | undefined;
  /** Change this request number to bring the current match back into view without changing it. */
  matchRevealRequest?: number | undefined;
  /** Called with the match a step or a new query moves to. */
  onMatchIndexChange?: ((index: number) => void) | undefined;
  /** Draws the find controls in place of the viewer's own; returning `null` draws none. */
  renderSearch?: ((search: PdfSearchControls) => ReactNode) | undefined;
  /** Context menu entries placed after Copy for a selection that starts on a page. */
  getSelectionMenuItems?: ((selection: PdfSelection<V>) => readonly MenuEntry[]) | undefined;
  /** Context menu entries for a secondary click on a page without a selection. */
  getPageMenuItems?: ((target: PdfPagePoint<V>) => readonly MenuEntry[]) | undefined;
  /**
   * Icons for the viewer's own menu actions, by action: an icon for `copy`, which has none by
   * default. The caller's entries take theirs from the entry.
   */
  menuIcons?: PdfMenuIcons | undefined;
  /**
   * Called with a handle on each document that opens, for reading the text of any page without
   * drawing or scrolling to it, and with `null` when the document closes: on a new source, a
   * failure or unmount, after which the old handle refuses reads.
   */
  onDocumentChange?: ((document: PdfDocumentAccess<V, C> | null) => void) | undefined;
  /**
   * Called with the spot of a primary click on a page, in points from its top-left as displayed.
   * Clicks on links, controls and other interactive content, clicks the caller's own handlers
   * prevented, and the click that ends a text selection are not reported.
   */
  onPageClick?: ((target: PdfPagePoint<V>) => void) | undefined;
  /**
   * Called with the text the reader finishes selecting on the pages, on releasing the pointer or a
   * key, located as the selection context menu locates it, and with `null` once it is gone.
   */
  onSelectionChange?: ((selection: PdfSelection<V> | null) => void) | undefined;
  /** Called with where the top edge of the view falls whenever it moves, at most once a frame. */
  onVisiblePositionChange?: ((position: PdfVisiblePosition) => void) | undefined;
  /**
   * Draws a file the document carries in the file view, in place of the viewer's own drawing; a
   * result of `null` or `undefined` keeps the viewer's. Pictures always draw built in.
   */
  renderAttachment?: ((file: PdfAttachmentFile) => ReactNode) | undefined;
  /** Called when a file the document carries cannot be read, as it opens or saves. */
  onAttachmentError?: ((attachment: PdfAttachment, error: Error) => void) | undefined;
}

/** A file the document carries, in place of its pages: a PDF opens in a viewer of its own. */
function PdfViewerNestedFile<V extends PdfViewport, C extends PdfTextContent>({
  attachment,
  viewer,
  props,
}: {
  attachment: PdfAttachment;
  viewer: ReturnType<typeof usePdfViewer<V, C>>;
  props: PdfViewerProps<V, C>;
}) {
  return (
    <PdfViewerAttachmentView
      attachment={attachment}
      session={viewer.files.session}
      documentLabel={viewer.label}
      renderAttachment={props.renderAttachment}
      renderDocument={(file) => (
        <PdfViewer
          source={file.bytes}
          loadEngine={props.loadEngine}
          workerSrc={props.workerSrc}
          documentOptions={props.documentOptions}
          aria-label={file.name}
          renderAttachment={props.renderAttachment}
          onAttachmentError={props.onAttachmentError}
        />
      )}
    />
  );
}

/**
 * A PDF reader: pages drawn on canvas with selectable text and working links, zoom with fit modes,
 * rotation, page navigation, a sidebar of thumbnails and outline, find, printing and saving, and a
 * context menu, over a PDF engine the host injects, with caller content over the pages.
 */
export function PdfViewer<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
>(props: PdfViewerProps<V, C>) {
  const { ref } = props;
  const { className, id, toolbarSlot } = props;
  const viewer = usePdfViewer(props);
  const { pdf, pages, zoom, search, keyboard, refs } = viewer;
  const { shownId } = viewer.files.session;
  const shownAttachment = viewer.files.attachments.find((file) => file.id === shownId);
  // A nested file shows in place of the pages and their toolbar, which stay mounted underneath
  // with the reader's place in them.
  const toolbar = (
    <PdfViewerToolbar
      isHidden={shownAttachment !== undefined}
      label={viewer.label}
      isReady={viewer.isReady}
      zoom={zoom}
      pageCount={viewer.pageCount}
      currentPage={pages.currentPage}
      onPageChange={viewer.links.goToPage}
      search={search.controls}
      findFieldRef={refs.findFieldRef}
      sidebar={viewer.sidebar}
      commands={viewer.commands}
      onKeyDown={keyboard.onViewerKeyDown}
      actions={props.actions}
      leadingActions={props.leadingActions}
      renderSearch={props.renderSearch}
    />
  );
  return (
    <div
      ref={ref}
      {...hooks.root({
        className,
        props,
        data: {
          loading: pdf.status === 'loading',
          locked: pdf.status === 'password',
          error: pdf.status === 'error',
        },
      })}
      id={id}
      style={measuredProperty('pdf-viewer-scale', String(zoom.scale))}
    >
      {toolbarSlot ? <ProjectionContent slot={toolbarSlot}>{toolbar}</ProjectionContent> : toolbar}
      <PdfViewerStage
        label={viewer.label}
        pdf={pdf}
        view={viewer.view}
        scale={zoom.scale}
        pages={pages}
        search={search}
        scrollerRef={refs.scrollerRef}
        pagesRef={refs.pagesRef}
        menu={viewer.menu}
        onPageClick={viewer.gestures.onClick}
        links={viewer.links}
        isSidebarOpen={viewer.sidebar.isOpen}
        isHidden={shownAttachment !== undefined}
        attachments={{
          attachments: viewer.files.attachments,
          onOpen: viewer.files.session.open,
          onSave: viewer.files.session.save,
        }}
        onKeyDown={keyboard.onViewerKeyDown}
        onScrollerKeyDown={keyboard.onScrollerKeyDown}
        renderOverlay={props.renderPageOverlay}
        onPageError={props.onPageError}
      />
      {shownAttachment ? (
        <PdfViewerNestedFile attachment={shownAttachment} viewer={viewer} props={props} />
      ) : null}
    </div>
  );
}
