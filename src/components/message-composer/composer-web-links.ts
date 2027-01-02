// Web addresses in a composed message (specs/MESSAGE-COMPOSER.md, UIC-MESSAGE-COMPOSER-4.17):
// reference tokens over the addresses written as plain text, and the chip that shows one.

import { GlobeGlyph } from '../../core/glyphs.js';
import { findWebAddresses, webAddressHref } from '../markdown/markdown-web-links.js';
import type { MessageComposerMessage, MessageComposerToken } from './composer-message.js';
import type {
  MessageReferenceData,
  MessageReferencePresentation,
  MessageReferenceResolver,
} from './message-reference.js';

/**
 * Markdown that holds no address of its own: fenced code, code spans, a link's text and
 * destination, an autolink and an HTML tag.
 */
const writtenElsewhere =
  /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\1[^\n]*$|(?![\s\S]))|(`+)[^`]*?\2|!?\[[^\]\n]*\]\([^)\n]*\)|<[^>\n]*>/gmu;

/** The text with the Markdown that holds no address of its own blanked, keeping every offset. */
function blankWrittenElsewhere(text: string): string {
  return text.replaceAll(writtenElsewhere, (part) => part.replaceAll(/[^\n]/gu, ' '));
}

/**
 * The message with a reference token over each web address written in its text as plain text,
 * whose `id` and `label` are the address as written: not in code, a link or a tag, nor under a
 * token there already. The text stays as it is; a message without a new address comes back as it
 * was.
 */
export function withWebLinks(message: MessageComposerMessage): MessageComposerMessage {
  const { text, tokens } = message;
  const found = findWebAddresses(blankWrittenElsewhere(text)).filter(
    ({ start, end }) => !tokens.some((token) => token.start < end && start < token.end),
  );
  if (found.length === 0) return message;
  const added = found.map(({ start, end, address }): MessageComposerToken => ({
    start,
    end,
    kind: 'reference',
    id: address,
    label: address,
  }));
  return { text, tokens: [...tokens, ...added].sort((a, b) => a.start - b.start) };
}

/** The web address a reference token stands for: one whose `id` and `label` are the same address. */
export function readTokenAddress(
  reference: Pick<MessageReferenceData, 'id' | 'label'>,
): string | undefined {
  if (reference.id !== reference.label) return undefined;
  const [only] = findWebAddresses(reference.id);
  return only?.start === 0 && only.end === reference.id.length ? only.address : undefined;
}

/** The web addresses a message's references stand for, each once, in order. */
export function listMessageAddresses(message: MessageComposerMessage): string[] {
  const addresses = withWebLinks(message).tokens.flatMap((token) =>
    token.kind === 'reference' ? (readTokenAddress(token) ?? []) : [],
  );
  return [...new Set(addresses)];
}

/** How a web address's chip shows: a globe before the address, which it opens in a new tab. */
function presentAddress(reference: MessageReferenceData): MessageReferencePresentation | undefined {
  const address = readTokenAddress(reference);
  if (address === undefined) return undefined;
  return { icon: GlobeGlyph, href: webAddressHref(address), isExternal: true };
}

/**
 * The host's resolver with web addresses shown as links: the host's answer for a reference it
 * knows, otherwise a web address's chip.
 */
export function resolveWebAddresses(
  getReference: MessageReferenceResolver | undefined,
): MessageReferenceResolver {
  return (reference) => getReference?.(reference) ?? presentAddress(reference);
}
