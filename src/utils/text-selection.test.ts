import { describe, expect, it } from 'vitest';
import {
  clearTextSelection,
  hasTextSelectionIn,
  readTextSelection,
  startedTextSelectionIn,
} from './text-selection.js';

/** Two paragraphs in `parent`. */
function addParagraphs(parent: ParentNode) {
  const paragraphs = ['First town', 'Second town'].map((text) => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    return paragraph;
  });
  parent.append(...paragraphs);
  const [first, second] = paragraphs;
  if (!first?.firstChild || !second?.firstChild) throw new Error('The paragraphs have no text');
  return { first, second, start: first.firstChild, end: second.firstChild };
}

describe('text selection', () => {
  it('UIC-PORTAL-1.8 reads what a document has selected, in the direction it was selected', () => {
    const { first, second, start, end } = addParagraphs(document.body);
    expect(readTextSelection(first)).toBeNull();
    document.getSelection()?.setBaseAndExtent(end, 6, start, 6);
    expect(readTextSelection(first)).toMatchObject({ isForward: false });
    expect(hasTextSelectionIn(first)).toBe(true);
    expect(startedTextSelectionIn(first)).toBe(false);
    expect(startedTextSelectionIn(second)).toBe(true);
    clearTextSelection(first);
    expect(readTextSelection(first)).toBeNull();
  });

  it('UIC-PORTAL-1.8 reads a selection in a shadow root by its composed range where the root does not answer', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const { first, second, start, end } = addParagraphs(root);
    const selection = document.getSelection();
    if (!selection) throw new Error('The document has no selection');
    // jsdom has neither reading; this is what the standard's gives for a drag from the second back.
    Object.assign(selection, {
      getComposedRanges: ({ shadowRoots }: { shadowRoots: ShadowRoot[] }) =>
        shadowRoots.includes(root)
          ? [
              {
                startContainer: start,
                startOffset: 6,
                endContainer: end,
                endOffset: 6,
                collapsed: false,
              },
            ]
          : [],
    });
    Object.defineProperty(selection, 'direction', { configurable: true, value: 'backward' });
    expect(readTextSelection(first)?.text).toBe('townSecond');
    expect(startedTextSelectionIn(second)).toBe(true);
    expect(startedTextSelectionIn(first)).toBe(false);
  });
});
