// URL scheme checks for links and images taken from authored content (specs/MARKUP.md).

/** The schemes `isSafeUrl` accepts by default. */
export const defaultUrlSchemes: readonly string[] = Object.freeze([
  'http',
  'https',
  'mailto',
  'tel',
]);

const schemePattern = /^([a-z][a-z0-9+.-]*):/i;

/** The scheme a browser reads in `url`: control characters and whitespace are ignored first. */
function readScheme(url: string): string | undefined {
  const compact = Array.from(url)
    .filter((char) => char > ' ' && char !== '\u007f')
    .join('');
  return schemePattern.exec(compact)?.[1]?.toLowerCase();
}

/**
 * The address of a collection row, dropped when it runs as script (`javascript:`, `vbscript:`).
 * React blocks such an address on an `<a>` it draws, but React Aria follows a row's address through
 * a link React never sees. Every other scheme stays, an app's own included.
 */
export function dropScriptUrl(href: string | undefined): string | undefined {
  const scheme = href === undefined ? undefined : readScheme(href);
  return scheme === 'javascript' || scheme === 'vbscript' ? undefined : href;
}

/**
 * Whether a URL from authored content is safe to render: relative (a path, `?query`, `#fragment`,
 * `//host`) or using one of `schemes`. Control characters and whitespace are ignored first, as a
 * browser ignores them, so `java\tscript:` reads as `javascript:`.
 */
export function isSafeUrl(url: string, schemes: readonly string[] = defaultUrlSchemes): boolean {
  const scheme = readScheme(url);
  return scheme === undefined || schemes.some((allowed) => allowed.toLowerCase() === scheme);
}

/**
 * Attributes for an `<img>` whose source comes from authored content: it sends no `Referer`, so
 * it does not reveal the page's URL, and it loads only near the viewport and off the main thread,
 * so an image in an unread part of the page does not report that the page was opened.
 */
export const untrustedImageProps = Object.freeze({
  referrerPolicy: 'no-referrer',
  loading: 'lazy',
  decoding: 'async',
} as const);
