// URL scheme checks for links and images taken from authored content (specs/MARKUP.md).

/** The schemes `isSafeUrl` accepts by default. */
export const defaultUrlSchemes: readonly string[] = Object.freeze([
  'http',
  'https',
  'mailto',
  'tel',
]);

const externalPattern = /^(?:https?:|\/\/)/i;

/** The characters of an address without the control characters and whitespace a browser ignores. */
function* readCharacters(url: string): Generator<string> {
  for (const char of url) {
    if (char > ' ' && char !== '\u007f') yield char;
  }
}

/**
 * The scheme a browser reads in `url`: control characters and whitespace are ignored first. It
 * stops at the first character no scheme holds, since a `data:` address can hold a whole picture.
 */
function readScheme(url: string): string | undefined {
  let scheme = '';
  for (const char of readCharacters(url)) {
    if (char === ':') return scheme === '' ? undefined : scheme.toLowerCase();
    if (!(scheme === '' ? /[a-z]/i : /[a-z0-9+.-]/i).test(char)) return undefined;
    scheme += char;
  }
  return undefined;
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
 * Whether a link leaves for a site it names itself: an `http:` or `https:` address, or `//host`,
 * also written with backslashes, which a browser reads as slashes.
 */
export function isExternalUrl(url: string): boolean {
  let start = '';
  for (const char of readCharacters(url)) {
    start += char;
    if (start.length >= 'https:'.length) break;
  }
  return externalPattern.test(start.replaceAll('\\', '/'));
}

/** The host an external address names, or undefined for any other address. */
export function readExternalHost(url: string): string | undefined {
  if (!isExternalUrl(url)) return undefined;
  try {
    // The base gives `//host` a scheme; it never names the host itself.
    return new URL([...readCharacters(url)].join(''), 'https://localhost').hostname;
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
