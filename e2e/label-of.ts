import type { Locator } from '@playwright/test';

type ControlRole = 'radio' | 'checkbox' | 'switch';

/**
 * The label in `scope` that wraps the visually hidden native control of this role and name (a React
 * Aria radio, checkbox or switch). A reader presses the label, which is what draws the control; the
 * input itself has no box, so Playwright's actionability checks never pass on it. Works across
 * shadow roots, which an XPath ancestor step does not.
 */
export function labelOf(
  scope: Locator,
  role: ControlRole,
  options: { name: string | RegExp; exact?: boolean },
): Locator {
  return scope.locator('label').filter({ has: scope.page().getByRole(role, options) });
}
