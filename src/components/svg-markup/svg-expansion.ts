// Bounds what a drawing's references paint (specs/SVG-MARKUP.md, UIC-SVG-MARKUP-1.5). A browser
// builds a copy of the whole target for every `<use>`, and paints a pattern, mask, clip path,
// marker or filter again for every element that names it, so groups that each point several times
// at the group before them multiply at every level.

import { walkTree } from '../../utils/walk-tree.js';
import type { SvgElementNode } from './parse-svg-markup.js';

/** The most elements a drawing's references may paint together, far above any icon's. */
const maxExpansion = 10_000;

/**
 * A `url(#id)` reference, quoted or not. The policy has already refused every other `url()`. As in
 * the policy's reading, whitespace around an unquoted ID is not part of it, while a quoted ID is
 * taken whole.
 */
export const urlReference = /url\(\s*(?:(["'])#([^"']*)\1|#([^\s"'()]*))\s*\)/gi;

/** A custom property a value reads, whose own value may hold a reference. */
const propertyRead = /var\(\s*(--[^\s,()]+)/gi;

/** Paint servers without elements to draw, which cost the same however often they are named. */
const gradientTags: ReadonlySet<string> = new Set(['lineargradient', 'radialgradient']);

/** Properties an element does not hand down to its content, so they paint their target once. */
const ownPaint = /^(?:mask|clip-path|filter)$/;

/** Whether an element of this tag draws the target of its `href`. Any other link does not. */
export function isDrawingLink(tag: string): boolean {
  return tag === 'use' || tag === 'pattern';
}

/** Whether naming an element draws its content: everything but a gradient. */
export function isDrawnTarget(target: SvgElementNode): boolean {
  return !gradientTags.has(target.tag.toLowerCase());
}

/** One thing to count: an element, or a custom property, with what drawing it draws. */
interface Drawn {
  /** Elements it draws itself: one, or none for a custom property. */
  own: number;
  /** Drawn once with it: an element's content, a link's target, a mask. */
  once: Drawn[];
  /** Handed down to its content and drawn for each element of it: a fill pattern, a marker. */
  each: Drawn[];
}

/** A value and the attribute or property it is written for. */
type Declaration = readonly [name: string, value: string];

/** An element's attributes, with the declarations of its `style` on their own. */
function declarationsOf({ attributes }: SvgElementNode): Declaration[] {
  return Object.entries(attributes).flatMap(([name, value]): Declaration[] => {
    if (name !== 'style') return [[name, value]];
    return value.split(';').map((declaration): Declaration => {
      const colon = declaration.indexOf(':');
      return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1)];
    });
  });
}

function childElements(element: SvgElementNode): SvgElementNode[] {
  return element.children.filter((child) => child.type === 'element');
}

/** The parts of a drawing by what names them. */
interface DrawnParts {
  ids: ReadonlyMap<string, SvgElementNode>;
  elements: Map<SvgElementNode, Drawn>;
  properties: Map<string, Drawn>;
}

/** What a value draws: the targets of its `url()`, and the custom properties it reads. */
function drawnByValue({ ids, elements, properties }: DrawnParts, value: string): Drawn[] {
  const targets = Array.from(value.matchAll(urlReference), ([, , quotedId, bareId]) =>
    ids.get(quotedId ?? bareId ?? ''),
  );
  return [
    ...targets.map((target) => target && isDrawnTarget(target) && elements.get(target)),
    ...Array.from(value.matchAll(propertyRead), ([, name = '']) => properties.get(name)),
  ].filter((drawn) => drawn !== undefined && drawn !== false);
}

/** The target of a link to a fragment of the drawing. */
function drawnByLink({ ids, elements }: DrawnParts, { attributes }: SvgElementNode) {
  const link = (attributes.href ?? attributes['xlink:href'])?.trim() ?? '';
  const target = link.startsWith('#') ? ids.get(link.slice(1)) : undefined;
  return target && elements.get(target);
}

/** Links one element, and the custom properties it sets, to what they draw. */
function linkElement(parts: DrawnParts, element: SvgElementNode, drawn: Drawn) {
  for (const child of childElements(element)) {
    const content = parts.elements.get(child);
    if (content) drawn.once.push(content);
  }
  const target = drawnByLink(parts, element);
  if (target && isDrawingLink(element.tag)) drawn.once.push(target);
  for (const [name, value] of declarationsOf(element)) {
    const named = drawnByValue(parts, value);
    if (name.startsWith('--')) parts.properties.get(name)?.once.push(...named);
    else if (ownPaint.test(name)) drawn.once.push(...named);
    else {
      drawn.each.push(...named);
      // An animation linked to an element elsewhere hands that element its values.
      target?.each.push(...named);
    }
  }
}

/** Every element of a drawing linked to what it draws. */
function linkDrawn(
  tree: SvgElementNode,
  ids: ReadonlyMap<string, SvgElementNode>,
): ReadonlyMap<SvgElementNode, Drawn> {
  const parts: DrawnParts = { ids, elements: new Map(), properties: new Map() };
  for (const element of walkTree([tree], childElements)) {
    parts.elements.set(element, { own: 1, once: [], each: [] });
    for (const [name] of declarationsOf(element)) {
      if (name.startsWith('--')) parts.properties.set(name, { own: 0, once: [], each: [] });
    }
  }
  for (const [element, drawn] of parts.elements) linkElement(parts, element, drawn);
  return parts.elements;
}

/** A thing being counted: what it still has to add, and the totals so far. */
interface Count {
  drawn: Drawn;
  /** Index of the next part, through `once` and then `each`. */
  next: number;
  once: number;
  each: number;
}

/**
 * Whether drawing `start` draws more than `limit` elements, its references included, or draws
 * itself. Each part is counted once and remembered, and the walk keeps its own stack, so a long
 * chain of references cannot exhaust the call stack.
 */
function drawsMoreThan(start: Drawn, limit: number): boolean {
  const known = new Map<Drawn, number | 'open'>();
  const stack: Count[] = [];
  const enter = (drawn: Drawn) => {
    known.set(drawn, 'open');
    stack.push({ drawn, next: 0, once: drawn.own, each: 0 });
  };
  enter(start);
  for (let count = stack.at(-1); count; count = stack.at(-1)) {
    const { once, each } = count.drawn;
    const isOnce = count.next < once.length;
    const part = isOnce ? once[count.next] : each[count.next - once.length];
    const total = part ? known.get(part) : count.once * (1 + count.each);
    if (part && total === undefined) {
      enter(part);
      continue;
    }
    if (total === undefined || total === 'open' || total > limit) return true;
    if (part) {
      count.next += 1;
      count[isOnce ? 'once' : 'each'] += total;
    } else {
      known.set(count.drawn, total);
      stack.pop();
    }
  }
  return false;
}

/**
 * Whether the references of a drawing draw more than a drawing may, or one of them draws itself.
 * `ids` are the elements the drawing defines by ID.
 */
export function isOverExpanded(
  tree: SvgElementNode,
  ids: ReadonlyMap<string, SvgElementNode>,
): boolean {
  if (ids.size === 0) return false;
  const elements = linkDrawn(tree, ids);
  const root = elements.get(tree);
  return root !== undefined && drawsMoreThan(root, elements.size + maxExpansion);
}
