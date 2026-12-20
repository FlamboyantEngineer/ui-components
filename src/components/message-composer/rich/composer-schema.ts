// The rich composer's document: lines of text and pills (mentions, commands and record
// references), and code blocks. It has no marks: the text is Markdown as typed.

import { type Node, type NodeSpec, Schema } from 'prosemirror-model';
import { composerHooks as hooks } from '../composer-hooks.js';
import { isTokenKind, type MessageComposerToken, tokenTriggers } from '../composer-message.js';

/**
 * What a pill node carries: its token, and the raw `text` it stands for in the message when that is
 * not its trigger character and label, as for a host trigger's entry.
 */
export type PillAttributes = Pick<
  MessageComposerToken,
  'kind' | 'id' | 'label' | 'recordType' | 'trigger' | 'bare'
> & { text?: string | undefined };

/**
 * A pill's raw text: its own, or its trigger character and label (`@Maria Santos`); a reference's
 * label, and a bare token's.
 */
export function toPillText({ kind, label, text, bare }: PillAttributes): string {
  return text || (bare ? label : `${tokenTriggers[kind]}${label}`);
}

/** A pill node's attributes, read as the schema stores them; a missing or wrong one takes its default. */
export function readPillAttributes({ attrs }: Node): PillAttributes {
  return {
    kind: isTokenKind(attrs.kind) ? attrs.kind : 'mention',
    id: typeof attrs.id === 'string' ? attrs.id : '',
    label: typeof attrs.label === 'string' ? attrs.label : '',
    recordType: typeof attrs.recordType === 'string' ? attrs.recordType : undefined,
    trigger: typeof attrs.trigger === 'string' ? attrs.trigger : undefined,
    bare: attrs.bare === true ? true : undefined,
    text: typeof attrs.text === 'string' ? attrs.text : undefined,
  };
}

/**
 * A pill's token without its range: `recordType`, `trigger` and `bare` only when the pill has
 * them.
 */
export function toPillToken({ kind, id, label, recordType, trigger, bare }: PillAttributes) {
  const token: PillAttributes = { kind, id, label };
  if (recordType !== undefined) token.recordType = recordType;
  if (trigger !== undefined) token.trigger = trigger;
  if (bare) token.bare = true;
  return token;
}

/** A pill node's raw text in the message. */
export function getPillText(node: Node): string {
  return toPillText(readPillAttributes(node));
}

const pill: NodeSpec = {
  inline: true,
  group: 'inline',
  atom: true,
  selectable: false,
  draggable: false,
  attrs: {
    kind: { default: 'mention' },
    id: { default: '' },
    label: { default: '' },
    recordType: { default: undefined },
    trigger: { default: undefined },
    bare: { default: undefined },
    text: { default: undefined },
  },
  leafText: getPillText,
  toDOM: (node) => [
    'span',
    {
      class: hooks.slotClass('pill'),
      'data-kind': readPillAttributes(node).kind,
      contenteditable: 'false',
    },
    getPillText(node),
  ],
};

/**
 * An image written in the text: atomic like a pill, but the reader can select it, drag it to
 * another place in the text and open its menu. Its raw text is the image token.
 */
const image: NodeSpec = {
  ...pill,
  selectable: true,
  draggable: true,
  toDOM: (node) => [
    'span',
    { class: hooks.slotClass('image'), contenteditable: 'false' },
    getPillText(node),
  ],
};

/** The composer's schema: paragraphs (one per line), code blocks, pills and images. */
export const composerSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      group: 'block',
      content: 'inline*',
      toDOM: () => ['p', 0],
      parseDOM: [{ tag: 'p' }],
    },
    codeBlock: {
      group: 'block',
      content: 'text*',
      marks: '',
      code: true,
      defining: true,
      attrs: { language: { default: '' } },
      toDOM: () => ['pre', { class: hooks.slotClass('code-block') }, ['code', 0]],
    },
    text: { group: 'inline' },
    pill,
    image,
  },
  marks: {},
});
