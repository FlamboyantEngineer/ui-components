// Renders MathML markup as React elements through the allow-list in `math-sanitize.ts`.

import { createElement, type ReactNode } from 'react';
import { isElement } from '../../utils/is-element.js';
import { isMathElement, parseMathElement, readMathAttributes } from './math-sanitize.js';

/** The longest source is typeset, in characters. */
export const DEFAULT_MATH_MAX_LENGTH = 10_000;

function toReact(node: Node, key: string): ReactNode {
  if (node.nodeType === 3) return node.textContent;
  if (!isElement(node)) return null;
  const element = node;
  const name = element.localName;
  // An element off the list is dropped with its content.
  if (!isMathElement(name)) return null;
  const children = [...element.childNodes].map((child, index) => toReact(child, String(index)));
  return createElement(name, { ...readMathAttributes(element), key }, ...children);
}

/**
 * The first `<math>` element of MathML markup as a React element, the same element
 * `sanitizeMathMarkup` keeps, or `null` when there is none.
 */
export function renderMathMarkup(markup: string): ReactNode {
  const math = parseMathElement(markup);
  return math === null ? null : toReact(math, '0');
}
