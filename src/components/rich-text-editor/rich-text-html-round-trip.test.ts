import { DOMParser } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { type HtmlNode, sanitizeHtml } from '../html-markup/sanitize-html.js';
import { toRichTextJson } from './editor-state.js';
import { getEngineSchema } from './engine-schema.js';
import type { RichTextDocument, RichTextNode } from './rich-text-document.js';
import { serializeRichTextHtml } from './rich-text-export.js';
import { createRichTextSchema } from './rich-text-schema.js';

const text = (value: string, marks?: RichTextNode['marks']): RichTextNode =>
  marks ? { type: 'text', text: value, marks } : { type: 'text', text: value };
const paragraph = (...content: RichTextNode[]): RichTextNode => ({ type: 'paragraph', content });
const item = (type: string, value: string, checked?: boolean): RichTextNode => {
  const node: RichTextNode = { type, content: [paragraph(text(value))] };
  if (checked !== undefined) node.attrs = { checked };
  return node;
};

/** Every node and mark of the default schema. */
const everything: RichTextDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [text('Pantry')] },
    paragraph(
      text('Bold', [{ type: 'bold' }]),
      text(' italic', [{ type: 'italic' }]),
      text(' under', [{ type: 'underline' }]),
      text(' struck', [{ type: 'strike' }]),
      text(' code', [{ type: 'code' }]),
      { type: 'hardBreak' },
      text('shop', [{ type: 'link', attrs: { href: 'https://example.org/shop', title: 'Shop' } }]),
    ),
    { type: 'blockquote', content: [paragraph(text('Quoted'))] },
    { type: 'codeBlock', content: [text('let x = 1;\nx += 1;')] },
    { type: 'horizontalRule' },
    { type: 'bulletList', content: [item('listItem', 'Plums')] },
    { type: 'orderedList', attrs: { start: 3 }, content: [item('listItem', 'Pears')] },
    {
      type: 'taskList',
      content: [item('taskItem', 'Buy flour', true), item('taskItem', 'Buy eggs', false)],
    },
  ],
};

/** Writes the sanitized tree back into DOM nodes, as `HtmlMarkup` shows it before its overrides. */
function appendNodes(parent: ParentNode, nodes: readonly HtmlNode[]): void {
  for (const node of nodes) {
    if (node.type === 'text') {
      parent.append(node.text);
      continue;
    }
    const element = document.createElement(node.tag);
    for (const [name, value] of Object.entries(node.attributes)) element.setAttribute(name, value);
    appendNodes(element, node.children);
    parent.append(element);
  }
}

describe('rich text HTML through the default HTML policy', () => {
  it('UIC-HTML-MARKUP-1.7 UIC-RICH-TEXT-EDITOR-10.1 keeps every default node and mark, task state included', () => {
    const schema = createRichTextSchema();
    const container = document.createElement('div');
    appendNodes(container, sanitizeHtml(serializeRichTextHtml(everything)));
    const parsed = toRichTextJson(DOMParser.fromSchema(getEngineSchema(schema)).parse(container));
    expect(parsed).toEqual(everything);
  });
});
