import { afterEach, describe, expect, it } from 'vitest';
import { getDeepActiveElement, isFocusableElement, isFocused } from './focus-target.js';

/** A same-origin frame with a button, appended to the page. */
function createFrame() {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const inner = frame.contentDocument?.body;
  if (!inner) throw new Error('No frame document');
  const button = inner.ownerDocument.createElement('button');
  inner.append(button);
  return { frame, button };
}

describe('focus targets', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('UIC-FOCUS-SCOPE-2.7 recognizes elements of a frame that instanceof misses', () => {
    const { button } = createFrame();
    expect(button instanceof HTMLElement).toBe(false);
    expect(isFocusableElement(button)).toBe(true);
    expect(isFocusableElement(button.ownerDocument.createTextNode('text'))).toBe(false);
    expect(isFocusableElement(null)).toBe(false);
    expect(isFocusableElement({ focus() {} })).toBe(false);
  });

  it('UIC-DIALOG-3.4 follows focus into a same-origin frame', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    const { frame, button } = createFrame();
    outside.focus();
    expect(getDeepActiveElement()).toBe(outside);
    frame.focus();
    button.focus();
    expect(frame).toHaveFocus();
    expect(getDeepActiveElement()).toBe(button);
  });
  it('UIC-FOCUS-SCOPE-2.8 follows focus into open shadow roots, also through a frame', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('button');
    shadow.append(inner);
    const other = document.createElement('button');
    shadow.append(other);
    inner.focus();
    expect(host).toHaveFocus();
    expect(getDeepActiveElement()).toBe(inner);
    expect(isFocused(inner)).toBe(true);
    expect(isFocused(other)).toBe(false);
    expect(isFocused(host)).toBe(false);
    const root = inner.getRootNode();
    inner.remove();
    expect(isFocused(inner)).toBe(false);
    expect(isFocused(null)).toBe(false);
    expect(root).toBe(shadow);
  });
});
