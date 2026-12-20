// The message a composer holds: Markdown text and the mentions, commands and record references
// placed in it.

import type { PersistentStateCodec } from '../../core/provider.js';
import { createJsonCodec } from '../../utils/json-codec.js';

/**
 * What a pill in the message stands for: a person, a command, a record the host names, an entry of
 * one of the host's own trigger vocabularies (`trigger`), or an image written in the text
 * (`image`, whose `id` is its source and `label` its alt text).
 */
export type MessageComposerTokenKind = 'mention' | 'command' | 'reference' | 'trigger' | 'image';

/** A pill in the message's text, by its range. */
export interface MessageComposerToken {
  /** Where the pill's text starts in `text`, in UTF-16 code units. */
  start: number;
  /** Where it ends in `text`, exclusive. */
  end: number;
  kind: MessageComposerTokenKind;
  /** The person, command, record or trigger entry that the pill identifies. */
  id: string;
  /** The pill's label, without the trigger character for mentions and commands. */
  label: string;
  /** A reference's record kind or scope, as the host names it. */
  recordType?: string | undefined;
  /** The `id` of the host trigger whose vocabulary a `trigger` token came from. */
  trigger?: string | undefined;
  /**
   * The token's text is its label alone, without its trigger character: a mention of an element
   * by its path (`sheet:C4:pin2`) rather than `@sheet:C4:pin2`.
   */
  bare?: boolean | undefined;
}

/** A composed message: Markdown text, and the pills in it as token ranges. */
export interface MessageComposerMessage {
  text: string;
  tokens: MessageComposerToken[];
}

/** Nonempty token ranges within the text's UTF-16 offsets, in document order. */
export function orderedMessageTokens({
  text,
  tokens,
}: MessageComposerMessage): MessageComposerToken[] {
  return tokens
    .filter(
      ({ start, end }) =>
        Number.isInteger(start) &&
        Number.isInteger(end) &&
        start >= 0 &&
        start < end &&
        end <= text.length,
    )
    .sort((a, b) => a.start - b.start);
}

/**
 * The character that opens a built-in token's completions and starts its text; a reference has
 * none, and a host trigger's token keeps the text it was inserted with.
 */
export const tokenTriggers: Readonly<Record<MessageComposerTokenKind, string>> = {
  mention: '@',
  command: '/',
  reference: '',
  trigger: '',
  image: '',
};

const tokenKinds: ReadonlySet<unknown> = new Set(Object.keys(tokenTriggers));

/** Whether a value names a kind of pill. */
export function isTokenKind(value: unknown): value is MessageComposerTokenKind {
  return tokenKinds.has(value);
}

export const emptyMessage: MessageComposerMessage = { text: '', tokens: [] };

/** Whether `value` has a token's required fields. */
function hasTokenFields(
  value: unknown,
): value is Pick<MessageComposerToken, 'start' | 'end' | 'kind' | 'id' | 'label'> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'start' in value &&
    typeof value.start === 'number' &&
    'end' in value &&
    typeof value.end === 'number' &&
    'kind' in value &&
    isTokenKind(value.kind) &&
    'id' in value &&
    typeof value.id === 'string' &&
    'label' in value &&
    typeof value.label === 'string'
  );
}

function isToken(value: unknown): value is MessageComposerToken {
  return (
    hasTokenFields(value) &&
    (!('recordType' in value) ||
      value.recordType === undefined ||
      typeof value.recordType === 'string') &&
    (!('trigger' in value) || value.trigger === undefined || typeof value.trigger === 'string') &&
    (!('bare' in value) || value.bare === undefined || typeof value.bare === 'boolean')
  );
}

/** Whether a value read back from storage is a message. */
function isMessage(value: unknown): value is MessageComposerMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'text' in value &&
    typeof value.text === 'string' &&
    'tokens' in value &&
    Array.isArray(value.tokens) &&
    value.tokens.every(isToken)
  );
}

/** Whether two tokens are the same pill over the same range. */
function isSameToken(a: MessageComposerToken, b: MessageComposerToken): boolean {
  return (
    a.start === b.start &&
    a.end === b.end &&
    a.kind === b.kind &&
    a.id === b.id &&
    a.label === b.label &&
    a.recordType === b.recordType &&
    a.trigger === b.trigger &&
    Boolean(a.bare) === Boolean(b.bare)
  );
}

/** Whether two messages hold the same text and tokens. */
export function isSameMessage(a: MessageComposerMessage, b: MessageComposerMessage): boolean {
  return (
    a.text === b.text &&
    a.tokens.length === b.tokens.length &&
    a.tokens.every((token, at) => {
      const other = b.tokens[at];
      return other !== undefined && isSameToken(token, other);
    })
  );
}

/**
 * Stores a draft as the message's JSON, whichever composer holds it, so plain and rich composers
 * read each other's drafts; anything else in storage reads as a parse failure.
 */
export function createMessageCodec<T>(
  toMessage: (value: T) => MessageComposerMessage,
  fromMessage: (message: MessageComposerMessage) => T,
): PersistentStateCodec<T> {
  const codec = createJsonCodec((value): MessageComposerMessage => {
    if (!isMessage(value)) throw new Error('Not a stored message.');
    return value;
  });
  return {
    stringify: (value) => codec.stringify(toMessage(value)),
    parse: (raw) => fromMessage(codec.parse(raw)),
  };
}
