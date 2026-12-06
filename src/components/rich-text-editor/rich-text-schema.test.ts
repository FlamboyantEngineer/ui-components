import { DOMParser, DOMSerializer } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { toRichTextJson } from './editor-state.js';
import { getEngineSchema } from './engine-schema.js';
import type { RichTextNode } from './rich-text-document.js';
import { createRichTextSchema, type RichTextSchema } from './rich-text-schema.js';

/** Parses HTML as pasted content is parsed. */
function parse(html: string, schema: RichTextSchema = createRichTextSchema()) {
  const container = document.createElement('div');
  container.innerHTML = html;
  return toRichTextJson(DOMParser.fromSchema(getEngineSchema(schema)).parse(container));
}

/** The node at `path`, each step an index into the content of the one before. */
function childAt(node: RichTextNode, ...path: number[]): RichTextNode {
  return path.reduce((parent, index) => requireDefined(parent.content?.[index]), node);
}

/** Renders a document's JSON with the schema's renderers. */
function render(json: RichTextNode, schema: RichTextSchema = createRichTextSchema()) {
  const engine = getEngineSchema(schema);
  const container = document.createElement('div');
  const fragment = DOMSerializer.fromSchema(engine).serializeFragment(
    engine.nodeFromJSON(json).content,
  );
  container.append(fragment);
  return container.innerHTML;
}

describe('createRichTextSchema', () => {
  it('UIC-RICH-TEXT-EDITOR-2.1 holds the default nodes and marks, named for common JSON', () => {
    const schema = createRichTextSchema();
    expect(schema.nodes).toEqual([
      'doc',
      'paragraph',
      'heading',
      'blockquote',
      'codeBlock',
      'horizontalRule',
      'bulletList',
      'orderedList',
      'listItem',
      'taskList',
      'taskItem',
      'text',
      'hardBreak',
    ]);
    expect(schema.marks).toEqual(['link', 'bold', 'italic', 'underline', 'strike', 'code']);
  });

  it('UIC-RICH-TEXT-EDITOR-2.1 parses and renders standard HTML', () => {
    const html =
      '<h2>Fruit</h2><p><strong>Ripe</strong> <em>pears</em> <u>and</u> <s>figs</s> <code>x</code><br>next</p>' +
      '<ol start="3"><li><p>Plums</p></li></ol><ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Pick</p></li></ul>' +
      '<blockquote><p>Quote</p></blockquote><pre>let x</pre><hr>';
    const json = parse(html);
    expect((json.content ?? []).map((node) => node.type)).toEqual([
      'heading',
      'paragraph',
      'orderedList',
      'taskList',
      'blockquote',
      'codeBlock',
      'horizontalRule',
    ]);
    expect(childAt(json, 0).attrs).toEqual({ level: 2 });
    expect(childAt(json, 2).attrs).toEqual({ start: 3 });
    expect(childAt(json, 3, 0).attrs).toEqual({ checked: true });
    expect((childAt(json, 1).content ?? []).map((node) => node.marks?.[0]?.type)).toEqual([
      'bold',
      undefined,
      'italic',
      undefined,
      'underline',
      undefined,
      'strike',
      undefined,
      'code',
      undefined,
      undefined,
    ]);
    expect(render(json)).toBe(
      '<h2>Fruit</h2><p><strong>Ripe</strong> <em>pears</em> <u>and</u> <s>figs</s> <code>x</code><br>next</p>' +
        '<ol start="3"><li><p>Plums</p></li></ol><ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" disabled="" checked=""></label><div><p>Pick</p></div></li></ul>' +
        '<blockquote><p>Quote</p></blockquote><pre><code>let x</code></pre><hr>',
    );
  });

  it('UIC-RICH-TEXT-EDITOR-2.1 keeps any whole list start, 0 and negatives included', () => {
    const starts = ['0', '-2', '7', 'abc', '', '1.5'].map(
      (start) => childAt(parse(`<ol start="${start}"><li><p>Item</p></li></ol>`), 0).attrs?.start,
    );
    expect(starts).toEqual([0, -2, 7, 1, 1, 1]);
    expect(childAt(parse('<ol><li><p>Item</p></li></ol>'), 0).attrs).toEqual({ start: 1 });
    expect(
      render({
        type: 'doc',
        content: [
          {
            type: 'orderedList',
            attrs: { start: 0 },
            content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }],
          },
        ],
      }),
    ).toBe('<ol start="0"><li><p></p></li></ol>');
  });

  it('UIC-RICH-TEXT-EDITOR-2.1 keeps only safe link addresses', () => {
    const json = parse(
      '<p><a href="https://example.com" title="Site">a</a><a href="javascript:alert(1)">b</a></p>',
    );
    expect(childAt(json, 0, 0).marks).toEqual([
      { type: 'link', attrs: { href: 'https://example.com', title: 'Site' } },
    ]);
    expect(childAt(json, 0, 1).marks).toBeUndefined();
    const unsafe = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'c', marks: [{ type: 'link', attrs: { href: 'javascript:x' } }] },
          ],
        },
      ],
    };
    expect(render(unsafe)).toBe('<p><a>c</a></p>');
  });

  it('UIC-RICH-TEXT-EDITOR-2.2 adds, replaces and removes node and mark types', () => {
    const schema = createRichTextSchema({
      nodes: {
        codeBlock: null,
        doc: null,
        heading: {
          group: 'block',
          content: 'text*',
          attrs: { level: { default: 2 } },
          parseDOM: [{ tag: 'h1' }, { tag: 'h2' }],
          toDOM: (element) => ['h2', { 'data-level': String(element.attrs.level) }, 0],
        },
        note: {
          group: 'block',
          content: 'paragraph+',
          parseDOM: [
            {
              tag: 'aside',
              getAttrs: (element) => (element.hasAttribute('hidden') ? false : null),
            },
          ],
          toDOM: (element) => ['aside', { 'data-type': element.type }, 0],
        },
      },
      marks: {
        strike: null,
        highlight: {
          excludes: 'code',
          parseDOM: [{ tag: 'mark', priority: 60 }],
          toDOM: () => ['mark', 0],
        },
      },
    });
    expect(schema.nodes).toContain('doc');
    expect(schema.nodes).not.toContain('codeBlock');
    expect(schema.nodes.indexOf('heading')).toBe(2);
    expect(schema.nodes.at(-1)).toBe('note');
    expect(schema.marks).toEqual(['link', 'bold', 'italic', 'underline', 'code', 'highlight']);
    const json = parse(
      '<h1>Title</h1><aside><p>Note <mark>this</mark></p></aside><aside hidden><p>x</p></aside>',
      schema,
    );
    expect(childAt(json, 0)).toEqual({
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Title' }],
    });
    expect(childAt(json, 1).type).toBe('note');
    expect(childAt(json, 1, 0, 1).marks).toEqual([{ type: 'highlight' }]);
    expect(render(json, schema)).toContain('<h2 data-level="2">Title</h2><aside data-type="note">');
  });

  it('UIC-RICH-TEXT-EDITOR-2.2 refuses schemas it did not create', () => {
    expect(() => getEngineSchema({ nodes: [], marks: [] })).toThrow(/createRichTextSchema/);
  });
});
