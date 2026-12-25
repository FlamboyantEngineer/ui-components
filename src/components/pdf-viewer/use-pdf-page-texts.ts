'use client';

import { useEffect, useState } from 'react';
import { mapBounded } from './map-bounded.js';
import { createPageText, type PdfPageText } from './pdf-search.js';
import { type LoadedPdf, type PdfLifetime, pdfRequestLimit } from './use-pdf-document.js';

type TextDocument = Pick<LoadedPdf, 'pages' | 'getTextContent'>;
interface ExtractedTexts {
  lifetime: PdfLifetime;
  texts: readonly PdfPageText[];
  /** The pages whose text request failed, asked for again on the next query. */
  failed: readonly number[];
  /** The query the last extraction ran for. */
  query: string;
}
const emptyText: PdfPageText = { text: '', starts: [], lengths: [] };

/** Which pages an extraction still needs: every page at first, then only the ones that failed. */
function pagesToExtract(loaded: TextDocument, query: string, result: ExtractedTexts | null) {
  if (!result) return Array.from(loaded.pages, (_, index) => index);
  return result.failed.length > 0 && result.query !== query ? result.failed : [];
}

/**
 * Extracts once per document lifetime, keeping partial results and the pages that failed. Each new query
 * asks again for the failed pages only, keeping the matches found meanwhile.
 */
export function usePdfPageTexts(loaded: TextDocument | null, lifetime: PdfLifetime, query: string) {
  const [extracted, setExtracted] = useState<ExtractedTexts | null>(null);
  const result = extracted?.lifetime === lifetime ? extracted : null;
  useEffect(() => {
    if (!loaded || !query) return undefined;
    const indexes = pagesToExtract(loaded, query, result);
    if (indexes.length === 0) return undefined;
    let isCancelled = false;
    const failed: number[] = [];
    void mapBounded(
      indexes.length,
      (at) => {
        const pageIndex = indexes[at] ?? 0;
        return loaded.getTextContent(pageIndex).then(createPageText, () => {
          failed.push(pageIndex);
          return emptyText;
        });
      },
      { limit: pdfRequestLimit, isCancelled: () => isCancelled },
    ).then((found) => {
      if (isCancelled) return;
      const texts = result ? [...result.texts] : Array.from(loaded.pages, () => emptyText);
      indexes.forEach((pageIndex, at) => {
        texts[pageIndex] = found[at] ?? emptyText;
      });
      setExtracted({ lifetime, texts, failed: failed.sort((a, b) => a - b), query });
    });
    return () => {
      isCancelled = true;
    };
  }, [lifetime, loaded, query, result]);
  return result;
}
