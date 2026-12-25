'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useLatest } from '../../utils/use-latest.js';
import { resolveDestination } from './pdf-destination.js';
import type { PdfLinkService, PdfTextContent, PdfViewport } from './pdf-engine.js';
import { useLinkService } from './pdf-link-service.js';
import type { LoadedPdf, PdfLifetime } from './use-pdf-document.js';
import type { PdfNavigationOrder } from './use-pdf-navigation.js';
import type { PdfPagesController } from './use-pdf-pages.js';

interface UsePdfLinksOptions<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
> {
  /** The open document as the reader turned it. */
  view: LoadedPdf<V, C> | null;
  /** The document's lifetime: `destination` is gone to once in each. */
  lifetime: PdfLifetime;
  /** A destination the document defines, gone to each time it changes. */
  destination?: string | null | undefined;
  /** The viewer's order of navigation requests. */
  navigation: PdfNavigationOrder;
  pages: Pick<PdfPagesController, 'currentPage' | 'scrollToPage'>;
}

export interface PdfLinks {
  /** Follows the document's links. */
  linkService: PdfLinkService;
  /** Sends the reader to a named or explicit destination of the open document. */
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- pdf.js destinations and actions are opaque values handed back to pdf.js.
  followDestination(destination: unknown): void;
  /** Sends the reader to a page, zero-based, superseding a destination still being looked up. */
  goToPage: (pageIndex: number) => void;
}

/**
 * Following the document's own links, outline and destinations: each is resolved against the open
 * document and carried out as a navigation request. `destination` is gone to when it changes and
 * when a document opens with it set. Only the latest request counts: a destination still being
 * looked up is dropped once any newer navigation starts (another destination, the reader going to
 * a page, the caller's `page` or `revealRect`, find or another document) or `destination` is
 * cleared.
 */
export function usePdfLinks<V extends PdfViewport, C extends PdfTextContent>(
  options: UsePdfLinksOptions<V, C>,
): PdfLinks {
  const latestRef = useLatest(options);
  const followDestination = useCallback(
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- pdf.js destinations and actions are opaque values handed back to pdf.js.
    (destination: unknown) => {
      const opened = latestRef.current.view;
      if (!opened) return;
      const ticket = latestRef.current.navigation.startRequest();
      void resolveDestination(opened, destination).then((resolved) => {
        const { view, navigation } = latestRef.current;
        if (resolved && view?.document === opened.document) {
          navigation.goTo(resolved(view.rotation), ticket);
        }
      });
    },
    [latestRef],
  );
  const goToPage = useCallback(
    (pageIndex: number) => {
      latestRef.current.navigation.startRequest();
      latestRef.current.pages.scrollToPage(pageIndex);
    },
    [latestRef],
  );
  const readPosition = useCallback(
    () => ({
      currentPage: latestRef.current.pages.currentPage,
      pageCount: latestRef.current.view?.pages.length ?? 0,
    }),
    [latestRef],
  );
  const linkService = useLinkService({ followDestination, goToPage, readPosition });

  const { destination, lifetime } = options;
  const document = options.view?.document;
  const followedRef = useRef<{ lifetime: PdfLifetime; destination: string } | null>(null);
  useEffect(() => {
    const followed = followedRef.current;
    if (!destination) {
      // Clearing the destination drops its lookup.
      if (followed) latestRef.current.navigation.startRequest();
      followedRef.current = null;
    } else if (
      document &&
      (followed?.lifetime !== lifetime || followed.destination !== destination)
    ) {
      followedRef.current = { lifetime, destination };
      followDestination(destination);
    }
  }, [destination, document, followDestination, latestRef, lifetime]);

  return { linkService, followDestination, goToPage };
}
