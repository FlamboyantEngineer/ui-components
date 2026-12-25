import type { Locator } from '@playwright/test';
import { expect } from './fixtures.js';

/** The border, fill and gap an element is drawn with. */
function edgeOf(target: Locator) {
  return target.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      edge: `${style.borderTopWidth} ${style.borderTopStyle}`,
      edgeColor: style.borderTopColor,
      fill: style.backgroundColor,
      fillArea: style.backgroundClip,
      gap: style.paddingTop,
    };
  });
}

/** Asserts that an unfilled read-only control has a dashed edge in a color that shows. */
export async function expectDashedEdge(target: Locator): Promise<void> {
  const empty = await edgeOf(target);
  expect(empty.edge).toBe('1px dashed');
  expect(empty.edgeColor).not.toMatch(/^rgba\(.*, 0\)$/);
}

/** Asserts that a filled read-only control keeps the editable one's fill inside a dashed edge. */
export async function expectDashedFill(readOnly: Locator, editable: Locator): Promise<void> {
  const locked = await edgeOf(readOnly);
  const plain = await edgeOf(editable);
  expect(locked.fill).toBe(plain.fill);
  // The dashes take the fill's color, so a pixel of the page's ground parts the two.
  expect(locked).toMatchObject({
    edge: '1px dashed',
    edgeColor: plain.fill,
    fillArea: 'content-box',
    gap: '1px',
  });
  expect(plain.fillArea).toBe('border-box');
}
