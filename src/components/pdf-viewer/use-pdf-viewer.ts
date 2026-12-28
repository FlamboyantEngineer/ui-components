'use client';

import { useMemo, useRef, useState } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import type { PdfTextContent, PdfViewport } from './pdf-engine.js';
import type { PdfViewerProps } from './pdf-viewer.js';
import type { PdfSize } from './pdf-zoom.js';
import { usePdfFiles } from './use-attachment-session.js';
import { usePdfAccess } from './use-pdf-access.js';
import { usePdfCommands } from './use-pdf-commands.js';
import { usePdfContextMenu } from './use-pdf-context-menu.js';
import { type LoadedPdf, usePdfDocument } from './use-pdf-document.js';
import { usePdfGestures } from './use-pdf-gestures.js';
import { usePdfKeyboard } from './use-pdf-keyboard.js';
import { usePdfLinks } from './use-pdf-links.js';
import { usePageViewports, usePdfNavigation } from './use-pdf-navigation.js';
import { usePdfPages } from './use-pdf-pages.js';
import { usePdfRotation } from './use-pdf-rotation.js';
import { usePdfSearch } from './use-pdf-search.js';
import { usePdfVisiblePosition } from './use-pdf-visible-position.js';
import { usePdfZoom } from './use-pdf-zoom.js';
import { usePinchZoom } from './use-pinch-zoom.js';

const noSizes: readonly PdfSize[] = [];

/** The turned document, marked to leave its annotations undrawn when they are switched off. */
function useAnnotatedView<V extends PdfViewport, C extends PdfTextContent>(
  view: LoadedPdf<V, C> | null,
  showAnnotations: boolean,
): LoadedPdf<V, C> | null {
  return useMemo(
    () => (view && !showAnnotations ? { ...view, hidesAnnotations: true } : view),
    [view, showAnnotations],
  );
}

/**
 * Everything a viewer holds: the document, its pages, zoom, rotation, find, navigation, links,
 * context menu, keyboard and commands, wired together from the viewer's props.
 */
export function usePdfViewer<V extends PdfViewport, C extends PdfTextContent>(
  props: PdfViewerProps<V, C>,
) {
  const strings = useText(commonStrings, contentStrings);
  const label = props['aria-label'] ?? strings.document;
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const pagesRef = useRef<HTMLDivElement | null>(null);
  const findFieldRef = useRef<HTMLInputElement | null>(null);
  const [isSidebarOpen, setSidebarOpen] = useState(props.defaultSidebarOpen ?? false);
  const pdf = usePdfDocument(props);
  const { status, loaded, lifetime } = pdf;
  const isReady = status === 'ready';
  const pageCount = loaded?.pages.length ?? 0;
  const pages = usePdfPages({ scrollerRef, document: lifetime, pageCount });
  const rotation = usePdfRotation({ loaded, pages });
  const view = useAnnotatedView(rotation.view, props.showAnnotations ?? true);
  const defaultZoom = props.defaultZoom ?? 'page-width';
  const zoom = usePdfZoom({
    zoom: props.zoom,
    defaultZoom,
    zoomLevels: props.zoomLevels,
    sizes: view?.sizes ?? noSizes,
    scrollerRef,
    pagesRef,
    pages,
    onZoomChange: props.onZoomChange,
  });
  const { scale } = zoom;
  const isDocumentError = status === 'error';
  const search = usePdfSearch({ ...props, loaded, lifetime, pages, isDocumentError });
  const opened = { document: loaded, lifetime, isReady, pageCount };
  const navigation = usePdfNavigation({ ...props, ...opened, scale, scrollerRef, pages, search });
  usePageViewports({ ...props, loaded: view, nearPages: pages.nearPages, scale });
  const links = usePdfLinks({ ...props, view, lifetime, navigation, pages });
  const menu = usePdfContextMenu({
    ...props,
    loaded: view,
    scale,
    scrollerRef,
    elements: pages.elements,
  });
  const gestures = usePdfGestures({ ...props, view, scale, scrollerRef, elements: pages.elements });
  usePdfAccess({ view, onDocumentChange: props.onDocumentChange });
  usePdfVisiblePosition({
    scrollerRef,
    pages,
    scale,
    document: loaded,
    layout: view?.rotation,
    onVisiblePositionChange: props.onVisiblePositionChange,
  });
  usePinchZoom({ engine: loaded?.engine ?? null, scrollerRef, pagesRef, zoom });
  const keyboard = usePdfKeyboard({
    isReady,
    zoom,
    defaultZoom,
    pages: { ...pages, scrollToPage: links.goToPage },
    pageCount,
    findFieldRef,
  });
  const commands = usePdfCommands({ ...props, view, rotate: rotation.rotate, label, scrollerRef });
  return {
    label,
    pdf,
    view,
    isReady,
    pageCount,
    pages,
    zoom,
    search,
    links,
    menu,
    gestures,
    keyboard,
    commands,
    files: usePdfFiles({ loaded, rootRef: scrollerRef, onError: props.onAttachmentError }),
    sidebar: { isOpen: isSidebarOpen, setOpen: setSidebarOpen },
    refs: { scrollerRef, pagesRef, findFieldRef },
  };
}
