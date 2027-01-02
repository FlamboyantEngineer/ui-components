// Web addresses written as plain text become links of the same words (UIC-MARKDOWN-1.15).

import type { MarkdownInline, MarkdownText } from './markdown-nodes.js';

/** Where an address may start: `http://`, `https://` or `www.`, in any case. */
const addressStart = /https?:\/\/|www\./giu;

/** A character that ends an address: space, `<`, `>`, quotes, `|` or one unseen. */
const stopCharacter = /[\s<>"'`|\p{Cc}\p{Cf}]/u;

/** A character before an address that puts its start inside a word, a path or a mail address. */
const joiningCharacter = /[\p{L}\p{N}_\-./@:]/u;

/** Punctuation that closes the sentence an address ends, rather than the address. */
const trailingPunctuation = /[.,:;!?*_~]/u;

/** Each closing bracket and the bracket it closes. */
const closers = new Map([
  [')', '('],
  [']', '['],
  ['}', '{'],
]);

/** A host of dotted labels of letters, digits and inner hyphens, with an optional port. */
const hostPattern =
  /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+[\p{L}\p{N}]{2,}(?::\d{1,5})?$/u;

/** The end of an address that starts at `start`: before a stop, an unopened bracket or end punctuation. */
function readAddressEnd(text: string, start: number): number {
  const open: string[] = [];
  let end = start;
  for (const char of text.slice(start)) {
    if (stopCharacter.test(char)) break;
    const opener = closers.get(char);
    if (opener !== undefined) {
      if (open.at(-1) !== opener) break;
      open.pop();
    } else if (char === '(' || char === '[' || char === '{') {
      open.push(char);
    }
    end += char.length;
  }
  while (end > start && trailingPunctuation.test(text[end - 1] ?? '')) end -= 1;
  return end;
}

/** The address's host, after its scheme and before its path, query or fragment. */
function readHost(address: string): string {
  const rest = address.replace(/^https?:\/\//iu, '');
  const stop = rest.search(/[/?#]/u);
  return stop === -1 ? rest : rest.slice(0, stop);
}

/** Whether an address names a valid host, no user or password, and holds no backslash. */
function isWebAddress(address: string): boolean {
  const host = readHost(address);
  return !address.includes('\\') && !host.includes('@') && hostPattern.test(host);
}

/** Where a web address lies in `text`, and the address as written. */
interface WebAddressRange {
  start: number;
  end: number;
  address: string;
}

/** The web addresses written in plain text, in order, by the rules of UIC-MARKDOWN-1.15. */
export function findWebAddresses(text: string): WebAddressRange[] {
  const found: WebAddressRange[] = [];
  let kept = 0;
  for (const match of text.matchAll(addressStart)) {
    const start = match.index;
    if (start < kept || joiningCharacter.test(text[start - 1] ?? ' ')) continue;
    const end = readAddressEnd(text, start);
    const address = text.slice(start, end);
    if (end - start <= match[0].length || !isWebAddress(address)) continue;
    found.push({ start, end, address });
    kept = end;
  }
  return found;
}

/** The link an address opens: `https://` before one that starts with `www.`. */
export function webAddressHref(address: string): string {
  return /^www\./iu.test(address) ? `https://${address}` : address;
}

/** The text of a text node with each web address in it made a link. */
function linkText(node: MarkdownText): MarkdownInline[] {
  const { text } = node;
  const found = findWebAddresses(text);
  if (found.length === 0) return [node];
  const nodes: MarkdownInline[] = [];
  let kept = 0;
  for (const { start, end, address } of found) {
    if (start > kept) nodes.push({ type: 'text', text: text.slice(kept, start) });
    const href = webAddressHref(address);
    nodes.push({ type: 'link', href, title: null, children: [{ type: 'text', text: address }] });
    kept = end;
  }
  if (kept < text.length) nodes.push({ type: 'text', text: text.slice(kept) });
  return nodes;
}

/**
 * Inline nodes with the web addresses written as plain text made links: not inside a link, code or
 * an image, which stay as written.
 */
export function linkWebAddresses(nodes: readonly MarkdownInline[]): MarkdownInline[] {
  return nodes.flatMap((node): MarkdownInline[] => {
    if (node.type === 'text') return linkText(node);
    if (node.type === 'emphasis' || node.type === 'strong' || node.type === 'strikethrough') {
      return [{ ...node, children: linkWebAddresses(node.children) }];
    }
    // Links, images, code and line breaks stay as written.
    return [node];
  });
}
