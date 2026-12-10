// Plain text and HTML from a document, without a browser document, so a server can render them.

import type { DOMOutputSpec, Mark, Node } from 'prosemirror-model';
import { requireDefined } from '../../utils/require-defined.js';
import { getEngineSchema } from './engine-schema.js';
import type { RichTextNode } from './rich-text-document.js';
import { getDefaultRichTextSchema, type RichTextSchema } from './rich-text-schema.js';

export interface RichTextExportOptions {
  /** The schema the document follows. Defaults to the default schema. */
  schema?: RichTextSchema | undefined;
}

const voidElements = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);
const tagName = /^[a-z][a-z0-9-]*$/i;
const attributeName = /^[a-z_:][a-z0-9_.:-]*$/i;

function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeAttribute(value: string): string {
  return escapeText(value).replaceAll('"', '&quot;');
}

/** An attribute value as a rendering spec gives it; `null` and `undefined` omit the attribute. */
type AttributeValue = string | number | boolean | null | undefined;

type SpecAttributes = Readonly<Record<string, AttributeValue>>;

function renderAttributes(attributes: SpecAttributes): string {
  return Object.entries(attributes)
    .filter(([name, value]) => attributeName.test(name) && value !== null && value !== undefined)
    .map(([name, value]) => ` ${name}="${escapeAttribute(String(value))}"`)
    .join('');
}

/** Whether a spec item is an object rather than a child spec or the content hole. */
function isSpecObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAttributeValue(value: unknown): value is AttributeValue {
  return value === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof value);
}

/** Whether a spec's attributes object holds only values an attribute can take. */
function isAttributes(value: unknown): value is SpecAttributes {
  return isSpecObject(value) && Object.values(value).every(isAttributeValue);
}

/** Writes a rendering spec as HTML, with `content` in its hole. */
function renderSpec(spec: DOMOutputSpec, content: string): string {
  if (typeof spec === 'string') return escapeText(spec);
  if (!Array.isArray(spec)) return content;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an array output spec starts with its tag name
  const [name, ...rest] = spec as readonly [string, ...unknown[]];
  if (!tagName.test(name)) return content;
  const attributes = isSpecObject(rest[0]) ? rest.shift() : undefined;
  const children = rest
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a spec's children are output specs or the content hole 0
    .map((child) => (child === 0 ? content : renderSpec(child as DOMOutputSpec, content)))
    .join('');
  const open = `<${name}${isAttributes(attributes) ? renderAttributes(attributes) : ''}>`;
  return voidElements.has(name.toLowerCase()) ? open : `${open}${children}</${name}>`;
}

// The hole of a mark's element while its open and close tags are split apart. Rendered text and
// attribute values escape `<`, and every tag the export writes names its element, so `<>` never
// appears in rendered HTML otherwise, whatever characters a mark's attributes hold.
const contentHole = '<>';

function renderMarkOpen(mark: Mark) {
  const spec = mark.type.spec.toDOM?.(mark, true) ?? ['span', 0];
  const html = renderSpec(spec, contentHole);
  const at = html.indexOf(contentHole);
  if (at < 0) return { open: html, close: '' };
  return { open: html.slice(0, at), close: html.slice(at + contentHole.length) };
}

/** The inline content of a text block, with runs of shared marks kept in one element. */
function renderInline(node: Node): string {
  let html = '';
  let active: Array<{ mark: Mark; close: string }> = [];
  node.forEach((child) => {
    let keep = 0;
    while (keep < active.length && keep < child.marks.length) {
      const mark = requireDefined(active[keep]).mark;
      if (mark.type.spec.spanning === false || !mark.eq(requireDefined(child.marks[keep]))) break;
      keep += 1;
    }
    for (const { close } of active.slice(keep).reverse()) html += close;
    active = active.slice(0, keep);
    for (const mark of child.marks.slice(keep)) {
      const { open, close } = renderMarkOpen(mark);
      html += open;
      active.push({ mark, close });
    }
    html += child.isText ? escapeText(child.text ?? '') : renderNode(child);
  });
  for (const { close } of active.reverse()) html += close;
  return html;
}

function renderNode(node: Node): string {
  let content = '';
  if (node.inlineContent) content = renderInline(node);
  else node.forEach((child) => (content += renderNode(child)));
  const spec = node.type.spec.toDOM?.(node);
  return spec ? renderSpec(spec, content) : content;
}

function readDocument(document: RichTextNode, options: RichTextExportOptions): Node {
  const schema = getEngineSchema(options.schema ?? getDefaultRichTextSchema());
  return schema.nodeFromJSON(document);
}

/**
 * The document as HTML, rendered as each node and mark type renders itself. Text and attribute
 * values are escaped and links keep only safe addresses.
 */
export function serializeRichTextHtml(
  document: RichTextNode,
  options: RichTextExportOptions = {},
): string {
  return renderNode(readDocument(document, options));
}

/** The document's text: one line per text block, and a line break for each hard break. */
export function serializeRichTextText(
  document: RichTextNode,
  options: RichTextExportOptions = {},
): string {
  const doc = readDocument(document, options);
  return doc.textBetween(0, doc.content.size, '\n');
}
