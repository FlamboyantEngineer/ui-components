// An allowlist HTML sanitizer that returns a plain, frozen tree instead of markup
// (specs/HTML-MARKUP.md). It never touches the DOM, so it also runs on the server.

import { mergeSafeRel } from '../../utils/merge-safe-rel.js';
import { requireDefined } from '../../utils/require-defined.js';
import { defaultUrlSchemes, isSafeUrl } from '../../utils/safe-url.js';
import { buildHtmlTree, type RawElement, type RawNode, reconcileHtmlTree } from './html-tree.js';

export interface HtmlElementNode {
  readonly type: 'element';
  /** The tag name, in lower case. */
  readonly tag: string;
  /** The attributes the policy kept, lower-case names, entities decoded. */
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly HtmlNode[];
}

export interface HtmlTextNode {
  readonly type: 'text';
  readonly text: string;
}

export type HtmlNode = HtmlElementNode | HtmlTextNode;

interface FilterLevel {
  iterator: Iterator<RawNode>;
  output: HtmlNode[];
  element: RawElement | null;
}

/** What `sanitizeHtml` keeps. Names are lower case. */
export interface HtmlPolicy {
  /** Elements kept. Any other element is unwrapped: its content stays in its place. */
  elements: readonly string[];
  /**
   * Attributes kept on kept elements. A name ending in `*` keeps every name it starts (`data-*`);
   * `name=value` keeps the attribute only with that exact value. The default keeps no `data-`
   * attribute but the task list markup the rich text editor writes (`data-type=taskItem`,
   * `data-checked=true`, …): the page gives those their meaning, so a host lists the ones its
   * content may carry.
   */
  attributes: readonly string[];
  /** URL schemes allowed in URL attributes (`href`, `src`, `cite`, …); relative URLs always pass. */
  schemes: readonly string[];
  /**
   * Class names content may use, each exact or a prefix ending in `*` (`tone-*`); `class` keeps
   * only these. Without it, `class` is kept only when `attributes` lists it, with any name. The
   * default keeps no class: the page gives classes their meaning.
   */
  classes?: readonly string[];
}

/** The policy `sanitizeHtml` and `HtmlMarkup` use unless given another: rich text, no forms. */
export const defaultHtmlPolicy: HtmlPolicy = Object.freeze({
  elements: Object.freeze(
    [
      'a abbr b bdi bdo blockquote br caption cite code col colgroup dd del details dfn div dl dt em',
      'figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q s samp small span',
      'strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr',
    ]
      .join(' ')
      .split(' '),
  ),
  attributes: Object.freeze(
    [
      'abbr alt cite colspan datetime dir headers height href lang open rel reversed',
      'rowspan scope span src start target title type width',
      'data-type=taskList data-type=taskItem data-checked=true data-checked=false',
    ]
      .join(' ')
      .split(' '),
  ),
  schemes: defaultUrlSchemes,
});

/** Attributes dropped whatever the policy allows: inline styles, embedded documents and tracking. */
const blockedAttributes = new Set(['style', 'srcdoc', 'ping']);

const urlAttributes = new Set([
  'action',
  'background',
  'cite',
  'formaction',
  'href',
  'longdesc',
  'poster',
  'src',
  'xlink:href',
]);

function isAllowedName(name: string, allowed: readonly string[]): boolean {
  return allowed.some((entry) =>
    entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : entry === name,
  );
}

/** Whether a policy's `attributes` keep `name` with `value`: by name, by prefix or as `name=value`. */
function isAllowedNameValue(name: string, value: string, allowed: readonly string[]): boolean {
  return isAllowedName(name, allowed) || allowed.includes(`${name}=${value}`);
}

function isSafeAttributeValue(name: string, value: string, schemes: readonly string[]): boolean {
  if (name === 'srcset') {
    return value
      .split(',')
      .every((candidate) => isSafeUrl(candidate.trim().split(/\s+/)[0] ?? '', schemes));
  }
  return !urlAttributes.has(name) || isSafeUrl(value, schemes);
}

/** Keeps the class names `classes` allows (any when absent), never a library hook (`ui-…`). */
function filterClassName(value: string, classes: readonly string[] | undefined): string {
  return value
    .split(/\s+/)
    .filter(
      (token) =>
        token &&
        !token.startsWith('ui-') &&
        (classes === undefined || isAllowedName(token, classes)),
    )
    .join(' ');
}

function isAllowedAttribute(name: string, value: string, policy: HtmlPolicy): boolean {
  return (
    (name === 'class' && policy.classes !== undefined) ||
    isAllowedNameValue(name, value, policy.attributes)
  );
}

/** An element whose `target` opens another window (a link, an image map area, a form) gives it no handle on the page. */
function withSafeRel(attributes: Record<string, string>): Record<string, string> {
  const rel = mergeSafeRel(attributes.target, attributes.rel);
  return rel === undefined ? attributes : { ...attributes, rel };
}

function filterAttributes(element: RawElement, policy: HtmlPolicy): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const [rawName, rawValue] of Object.entries(element.attributes)) {
    const name = rawName.toLowerCase();
    if (name.startsWith('on') || blockedAttributes.has(name) || Object.hasOwn(kept, name)) continue;
    if (!isAllowedAttribute(name, rawValue, policy)) continue;
    if (!isSafeAttributeValue(name, rawValue, policy.schemes)) continue;
    const value = name === 'class' ? filterClassName(rawValue, policy.classes) : rawValue;
    if (name === 'class' && !value) continue;
    kept[name] = value;
  }
  return withSafeRel(kept);
}

function filterNodes(nodes: readonly RawNode[], policy: HtmlPolicy): HtmlNode[] {
  const output: HtmlNode[] = [];
  const elements = new Set(policy.elements);
  const levels: FilterLevel[] = [{ iterator: nodes[Symbol.iterator](), output, element: null }];
  while (levels.length > 0) {
    const level = requireDefined(levels.at(-1));
    const next = level.iterator.next();
    if (next.done) {
      levels.pop();
      if (level.element) {
        requireDefined(levels.at(-1)).output.push(
          Object.freeze({
            type: 'element',
            tag: level.element.tag,
            attributes: Object.freeze(filterAttributes(level.element, policy)),
            children: Object.freeze(level.output),
          }),
        );
      }
      continue;
    }
    const node = next.value;
    if (typeof node === 'string') {
      level.output.push(Object.freeze({ type: 'text', text: node }));
      continue;
    }
    const isAllowed = !node.isUnwrapped && elements.has(node.tag);
    levels.push({
      iterator: node.children[Symbol.iterator](),
      output: isAllowed ? [] : level.output,
      element: isAllowed ? node : null,
    });
  }
  return output;
}

/**
 * Sanitizes an HTML fragment into a frozen tree of the elements and attributes `policy` allows.
 * Scripts, styles, frames, embedded objects and form fields are dropped with their content; other
 * elements outside the policy are unwrapped. Event handlers, inline styles, unsafe URLs and `ui-`
 * classes are dropped, and an element that opens a new tab gets `rel="noopener noreferrer"`.
 */
export function sanitizeHtml(
  markup: string,
  policy: HtmlPolicy = defaultHtmlPolicy,
): readonly HtmlNode[] {
  const nodes = buildHtmlTree(markup);
  reconcileHtmlTree(nodes, new Set(policy.elements));
  return Object.freeze(filterNodes(nodes, policy));
}
