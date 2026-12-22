'use client';

// What a list item and a citation's card show of a source: its title (a link when it has a URL),
// its site and its snippet (specs/CHAT.md).

import { isExternalUrl, isSafeUrl, readExternalHost } from '../../utils/safe-url.js';
import { Link } from '../link/link.js';

/** A source an answer drew on, such as a web page or a document. */
export interface ChatSource {
  id: string;
  title: string;
  /** Where the source lives. Without it the title is plain text. */
  url?: string | undefined;
  /** The site's name; defaults to the URL's host. */
  siteName?: string | undefined;
  /** A short passage of the source. */
  snippet?: string | undefined;
}

type SummarySlot = 'title' | 'site' | 'snippet';

/**
 * A source's address when it is safe to open (`isSafeUrl`): sources come from model output, so an
 * address with another scheme, such as `data:` or `file:`, is not linked.
 */
export function toSafeSourceUrl(url: string | undefined): string | undefined {
  return url && isSafeUrl(url) ? url : undefined;
}

export function ChatSourceSummary({
  source,
  slotClass,
}: {
  source: ChatSource;
  slotClass: (slot: SummarySlot) => string;
}) {
  const site = source.siteName ?? readExternalHost(source.url ?? '')?.replace(/^www\./, '');
  const href = toSafeSourceUrl(source.url);
  return (
    <>
      {href ? (
        <Link className={slotClass('title')} href={href} isExternal={isExternalUrl(href)}>
          {source.title}
        </Link>
      ) : (
        <span className={slotClass('title')}>{source.title}</span>
      )}
      {site ? <span className={slotClass('site')}>{site}</span> : null}
      {source.snippet ? <p className={slotClass('snippet')}>{source.snippet}</p> : null}
    </>
  );
}
