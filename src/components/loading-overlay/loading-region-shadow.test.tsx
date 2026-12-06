import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { deepActive, ShadowHost, shadowRootOf } from '../../../test/shadow-fixtures.js';
import { isShadowRoot } from '../../utils/is-element.js';
import { LoadingRegion } from './loading-overlay.js';

// Focus around a blocked region reaches into shadow roots (UIC-LOADING-OVERLAY-3.3).

const host = (name: string) => shadowRootOf(name);

function region(isLoading: boolean, content: ReactNode) {
  return (
    <LoadingRegion label="Saving" isLoading={isLoading}>
      {content}
    </LoadingRegion>
  );
}

/** Blocks and releases a tree, checking focus parks on the region and comes back to `input`. */
function expectFocusReturns(tree: (isLoading: boolean) => ReactNode, input: () => HTMLElement) {
  const { rerender } = render(<>{tree(false)}</>);
  const field = input();
  field.focus();
  rerender(<>{tree(true)}</>);
  const blocked = field.closest('.ui-loading-region') ?? findRegion(field);
  expect(blocked).toHaveAttribute('tabindex', '-1');
  expect(deepActive()).toBe(blocked);
  rerender(<>{tree(false)}</>);
  return field;
}

function findRegion(node: Node): Element | null {
  let current: Node | null = node;
  while (current) {
    if (current instanceof Element && current.classList.contains('ui-loading-region'))
      return current;
    current = current.parentNode ?? (isShadowRoot(current) ? current.host : null);
  }
  return null;
}

const shadowedRegion = (isLoading: boolean) => (
  <ShadowHost name="outer">{region(isLoading, <input aria-label="City" />)}</ShadowHost>
);

const nestedShadowRegion = (isLoading: boolean) => (
  <ShadowHost name="outer">
    {region(
      isLoading,
      <ShadowHost name="inner">
        <input aria-label="City" />
      </ShadowHost>,
    )}
  </ShadowHost>
);

const regionAroundShadowHost = (isLoading: boolean) =>
  region(
    isLoading,
    <ShadowHost name="field">
      <input aria-label="City" />
    </ShadowHost>,
  );

const shadowedRegionBesideButton = (isLoading: boolean) => (
  <>
    <ShadowHost name="outer">{region(isLoading, <input aria-label="City" />)}</ShadowHost>
    <button type="button">Elsewhere</button>
  </>
);

describe('LoadingRegion focus in shadow roots', () => {
  it('UIC-LOADING-OVERLAY-3.3 returns focus to an input of a region inside a shadow root', () => {
    const field = expectFocusReturns(shadowedRegion, () =>
      htmlElement(host('outer').querySelector('input')),
    );
    expect(deepActive()).toBe(field);
  });

  it('UIC-LOADING-OVERLAY-3.3 returns focus through nested shadow roots', () => {
    const field = expectFocusReturns(nestedShadowRegion, () => {
      const inner = shadowRootOf('inner', host('outer'));
      return htmlElement(inner?.querySelector('input'));
    });
    expect(deepActive()).toBe(field);
  });

  it('UIC-LOADING-OVERLAY-3.3 returns focus into a shadow host inside ordinary content', () => {
    const field = expectFocusReturns(regionAroundShadowHost, () =>
      htmlElement(host('field').querySelector('input')),
    );
    expect(deepActive()).toBe(field);
  });

  it('UIC-LOADING-OVERLAY-3.3 leaves focus the reader moved elsewhere', () => {
    const { rerender } = render(shadowedRegionBesideButton(false));
    host('outer').querySelector('input')?.focus();
    rerender(shadowedRegionBesideButton(true));
    const elsewhere = htmlElement(document.querySelector('button'));
    elsewhere.focus();
    rerender(shadowedRegionBesideButton(false));
    expect(elsewhere).toHaveFocus();
  });
});
