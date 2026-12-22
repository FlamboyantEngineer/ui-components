// URL scheme checks for links and images taken from authored content (specs/MARKUP.md).

/** The schemes `isSafeUrl` accepts by default. */
export const defaultUrlSchemes: readonly string[] = Object.freeze([
  'http',
  'https',
  'mailto',
  'tel',
]);

const schemePattern = /^([a-z][a-z0-9+.-]*):/i;
const externalPattern = /^(?:https?:|\/\/)/i;

/** The address without the control characters and whitespace a browser ignores. */
function readAddress(url: string): string {
  return Array.from(url)
    .filter((char) => char > ' ' && char !== '\u007f')
    .join('');
}

/**
 * Whether a URL from authored content is safe to render: relative (a path, `?query`, `#fragment`,
 * `//host`) or using one of `schemes`. Control characters and whitespace are ignored first, as a
 * browser ignores them, so `java\tscript:` reads as `javascript:`.
 */
export function isSafeUrl(url: string, schemes: readonly string[] = defaultUrlSchemes): boolean {
  const scheme = schemePattern.exec(readAddress(url))?.[1]?.toLowerCase();
  return scheme === undefined || schemes.some((allowed) => allowed.toLowerCase() === scheme);
}

/**
 * Whether a link leaves for a site it names itself: an `http:` or `https:` address, or `//host`,
 * also written with backslashes, which a browser reads as slashes.
 */
export function isExternalUrl(url: string): boolean {
  return externalPattern.test(readAddress(url).replaceAll('\\', '/'));
}

/** The host an external address names, or undefined for any other address. */
export function readExternalHost(url: string): string | undefined {
  if (!isExternalUrl(url)) return undefined;
  try {
    // The base gives `//host` a scheme; it never names the host itself.
    return new URL(readAddress(url), 'https://localhost').hostname;
  } catch {
    return undefined;
  }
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
