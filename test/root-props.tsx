// The contract every component's outermost element keeps: the caller's class, id, data attributes
// and ref all reach it, and it draws only the hooks its spec documents.

import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { expect } from 'vitest';
import { requireDefined } from '../src/utils/require-defined.js';
import { expectHooksMatchSpec } from './hooks.js';

const caller = { className: 'caller', id: 'caller-id', 'data-caller': 'probe' } as const;

type RootProps = typeof caller & { ref: (element: HTMLElement | SVGSVGElement | null) => void };

/**
 * Renders `element` with a caller's root props, checks that `.root` takes them all and that the page
 * holds only hooks of `spec`, `slots` among them. Returns the root.
 */
export function expectRootProps(
  element: (props: RootProps) => ReactElement,
  root: string,
  spec: string,
  slots?: readonly string[] | 'all',
): HTMLElement | SVGSVGElement {
  const received: Array<HTMLElement | SVGSVGElement> = [];
  render(
    element({
      ...caller,
      ref: (node) => {
        if (node) received.push(node);
      },
    }),
  );
  const outermost = requireDefined(received.at(-1));
  expect(outermost).toBe(document.querySelector(`.${root}`));
  expect(outermost).toHaveClass(root, 'caller');
  expect(outermost).toHaveAttribute('id', 'caller-id');
  expect(outermost).toHaveAttribute('data-caller', 'probe');
  expectHooksMatchSpec(document.body, spec, { slots, callerAttributes: ['data-caller'] });
  return outermost;
}
